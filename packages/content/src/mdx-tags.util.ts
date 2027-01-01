/**
 * Whitelisted pure JSX tag validators and deterministic Markdown formatters
 * consumed by `mdx-ast.util.ts`.
 *
 * @packageDocumentation
 */

import {
  DicePoolSpecDataSchema,
  ErrataNoteSchema,
  RealmError,
  RuleSlugSchema,
  SourceCitationSchema,
  V5CostDataSchema,
} from "@realm/common";
import type {
  DicePoolSpecData,
  ErrataNote,
  RuleSlug,
  SourceCitation,
  V5CostData,
} from "@realm/common";
import { z } from "zod";

/**
 * Whitelisted pure JSX formatting tags permitted inside rule MDX bodies.
 */
export const ALLOWED_MDX_TAGS = new Set<string>([
  "Plural",
  "CostDisplay",
  "DicePool",
  "RuleLink",
  "SourceList",
  "Callout",
  "RatingList",
]);

/** Allowed callout types for `<Callout>`. */
const CALLOUT_TYPES = new Set<string>(["note", "tip", "caution"]);

/** Schema for `<SourceList sources={...} />`. */
const SourcesListSchema = z.array(SourceCitationSchema).min(1);

/** Schema for optional `<SourceList errata={...} />`. */
const ErrataListSchema = z.array(ErrataNoteSchema);

/** Schema for a single dot-rating row inside `<RatingList ratings={...} />`. */
const RatingEntrySchema = z.object({
  dots: z.number().int().min(0).max(10),
  description: z.string().min(1),
});

/** Schema for `<RatingList ratings={...} />`. */
const RatingListSchema = z.array(RatingEntrySchema).min(1);

/** Inferred dot-rating entry shape used by `formatRatingList`. */
type RatingEntry = z.infer<typeof RatingEntrySchema>;

/** Options controlling deterministic rendering of pure MDX tags to Markdown. */
export interface RenderMdxOptions {
  /** Resolves a canonical rule slug to its display name for `<RuleLink />`. */
  resolveRuleName?: (slug: RuleSlug) => string | undefined;
  /**
   * Output format for `<RuleLink />` tags:
   * - `"bold"` (default): renders `**Label**` for plain Markdown consumers.
   * - `"rule-uri"`: renders `[Label](rule:<slug>)` for link-aware consumers.
   */
  linkFormat?: "bold" | "rule-uri";
}

/**
 * Asserts that a tag received only allowed attribute names.
 */
function assertAllowedAttrs(
  attrs: Map<string, unknown>,
  allowed: readonly string[],
  tagName: string,
  sourceName: string
): void {
  const allowedSet = new Set(allowed);
  for (const key of attrs.keys()) {
    if (!allowedSet.has(key)) {
      throw new RealmError(
        `Unknown attribute '${key}' on <${tagName}> in ${sourceName}`,
        { fields: { file: sourceName, tag: tagName, attribute: key } }
      );
    }
  }
}

/**
 * Formats a validated `V5CostData` object into concise Markdown text.
 */
function formatCostDisplay(cost: V5CostData): string {
  const parts: string[] = [];

  if (cost.kind === "free") {
    parts.push("Free");
  } else if (cost.kind === "rouse") {
    const noun = cost.rouseChecks === 1 ? "Rouse Check" : "Rouse Checks";
    parts.push(`${cost.rouseChecks} ${noun}`);
  } else if (cost.kind === "variable") {
    if (cost.rouseChecks !== undefined) {
      const noun = cost.rouseChecks === 1 ? "Rouse Check" : "Rouse Checks";
      parts.push(`${cost.rouseChecks}+ ${noun} (variable)`);
    } else {
      parts.push("Variable");
    }
  } else if (cost.rouseChecks !== undefined) {
    const noun = cost.rouseChecks === 1 ? "Rouse Check" : "Rouse Checks";
    parts.push(`Special (${cost.rouseChecks} ${noun})`);
  } else {
    parts.push("Special");
  }

  if (cost.kind !== "free") {
    if (cost.willpower !== undefined) {
      parts.push(`${cost.willpower} Willpower`);
    }
    if (cost.stainOnRouseFailure) {
      parts.push("Stain risk on Rouse failure");
    }
  }

  const base = parts.join(", ");
  return cost.note ? `${base} — ${cost.note}` : base;
}

/**
 * Formats a validated `DicePoolSpecData` object into readable Markdown text.
 */
function formatDicePool(pool: DicePoolSpecData): string {
  const attacker = pool.attacker.join(" + ");
  const core =
    pool.defender && pool.defender.length > 0
      ? `${attacker} vs. ${pool.defender.join(" + ")}`
      : attacker;
  const withDiff =
    pool.difficulty !== undefined
      ? `${core} (Difficulty ${pool.difficulty})`
      : core;
  return pool.note ? `${withDiff} — ${pool.note}` : withDiff;
}

/**
 * Converts a canonical slug's final segment into a fallback Title Case label.
 */
function humanizeSlug(slug: string): string {
  const parts = slug.split(":");
  const tail = parts[parts.length - 1] ?? slug;
  return tail
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Formats validated `sources` and optional `errata` arrays as a Markdown list.
 */
function formatSourceList(
  sources: readonly SourceCitation[],
  errata: readonly ErrataNote[] | undefined
): string {
  const lines = sources.map((src) => {
    const pages =
      src.pageEnd !== undefined && src.pageEnd !== src.page
        ? `pp. ${src.page}–${src.pageEnd}`
        : `p. ${src.page}`;
    const note = src.note ? ` (${src.note})` : "";
    return `- *${src.book}*, ${pages}${note}`;
  });

  if (errata && errata.length > 0) {
    for (const entry of errata) {
      const pagePart = entry.page !== undefined ? ` p. ${entry.page}` : "";
      const datePart = entry.date ? ` (${entry.date})` : "";
      lines.push(
        `- **Errata — ${entry.source}${pagePart}${datePart}:** ${entry.summary}`
      );
    }
  }

  return lines.join("\n");
}

/**
 * Formats a validated `ratings` array into deterministic Markdown rows.
 * Uses `[•](dots:N)` for link-aware renderers (`linkFormat: "rule-uri"`) and
 * readable plain Markdown (`- **•** — ...`) otherwise.
 */
function formatRatingList(
  ratings: readonly RatingEntry[],
  linkFormat: RenderMdxOptions["linkFormat"]
): string {
  return ratings
    .map((entry) => {
      const marker = entry.dots === 0 ? "0" : "•".repeat(entry.dots);
      return linkFormat === "rule-uri"
        ? `- [${marker}](dots:${entry.dots}) ${entry.description}`
        : `- **${marker}** — ${entry.description}`;
    })
    .join("\n");
}

/**
 * Wraps rendered callout body text in a standard Markdown blockquote.
 */
function formatCallout(
  type: string,
  title: string | undefined,
  innerMarkdown: string
): string {
  const label = title ?? type.charAt(0).toUpperCase() + type.slice(1);
  const bodyLines = innerMarkdown.trim().split("\n");
  const quoted = bodyLines.map((line) => (line.length > 0 ? `> ${line}` : ">"));
  return `> **${label}:**\n${quoted.join("\n")}`;
}

/**
 * Validates attributes for one of the 6 whitelisted pure MDX tags, records
 * any `<RuleLink>` reference, and returns its deterministic Markdown output.
 *
 * @param tagName - Pure JSX tag name
 * @param attrs - Resolved attribute map for the tag
 * @param sourceName - Source file identifier for diagnostic errors
 * @param ruleLinks - Collector for validated `<RuleLink>` slugs
 * @param innerMarkdown - Already-rendered inner Markdown (for `<Callout>`)
 * @param options - Optional tag rendering hooks
 * @returns Deterministic Markdown rendering of the tag
 * @throws {RealmError} If tag name or attributes violate contract rules
 */
export function validateAndRenderMdxTag(
  tagName: string,
  attrs: Map<string, unknown>,
  sourceName: string,
  ruleLinks: Set<RuleSlug>,
  innerMarkdown: string,
  options: RenderMdxOptions
): string {
  if (!ALLOWED_MDX_TAGS.has(tagName)) {
    throw new RealmError(
      `Disallowed MDX JSX tag '<${tagName}>' in ${sourceName}`,
      { fields: { file: sourceName, tag: tagName } }
    );
  }

  if (tagName === "Plural") {
    assertAllowedAttrs(
      attrs,
      ["count", "one", "many", "zero"],
      tagName,
      sourceName
    );
    const countVal = attrs.get("count");
    const oneVal = attrs.get("one");
    const manyVal = attrs.get("many");
    const zeroVal = attrs.get("zero");
    if (typeof countVal !== "number" || !Number.isFinite(countVal)) {
      throw new RealmError(
        `Invalid 'count' attribute on <Plural> in ${sourceName}: expected a number`,
        { fields: { file: sourceName, tag: tagName } }
      );
    }
    if (typeof oneVal !== "string" || typeof manyVal !== "string") {
      throw new RealmError(
        `<Plural> in ${sourceName} requires string 'one' and 'many' attributes`,
        { fields: { file: sourceName, tag: tagName } }
      );
    }
    if (zeroVal !== undefined && typeof zeroVal !== "string") {
      throw new RealmError(
        `Invalid 'zero' attribute on <Plural> in ${sourceName}: expected a string`,
        { fields: { file: sourceName, tag: tagName } }
      );
    }
    if (countVal === 0 && typeof zeroVal === "string") {
      return zeroVal;
    }
    return countVal === 1 ? oneVal : manyVal;
  }

  if (tagName === "CostDisplay") {
    assertAllowedAttrs(attrs, ["cost"], tagName, sourceName);
    const parsed = V5CostDataSchema.safeParse(attrs.get("cost"));
    if (!parsed.success) {
      throw new RealmError(
        `Invalid 'cost' attribute on <CostDisplay> in ${sourceName}`,
        { fields: { file: sourceName, error: parsed.error.message } }
      );
    }
    return formatCostDisplay(parsed.data);
  }

  if (tagName === "DicePool") {
    assertAllowedAttrs(attrs, ["pool"], tagName, sourceName);
    const parsed = DicePoolSpecDataSchema.safeParse(attrs.get("pool"));
    if (!parsed.success) {
      throw new RealmError(
        `Invalid 'pool' attribute on <DicePool> in ${sourceName}`,
        { fields: { file: sourceName, error: parsed.error.message } }
      );
    }
    return formatDicePool(parsed.data);
  }

  if (tagName === "RuleLink") {
    assertAllowedAttrs(attrs, ["slug", "label"], tagName, sourceName);
    const parsed = RuleSlugSchema.safeParse(attrs.get("slug"));
    if (!parsed.success) {
      throw new RealmError(
        `Invalid 'slug' attribute on <RuleLink> in ${sourceName}`,
        { fields: { file: sourceName, error: parsed.error.message } }
      );
    }
    const labelVal = attrs.get("label");
    if (
      labelVal !== undefined &&
      (typeof labelVal !== "string" || labelVal.trim().length === 0)
    ) {
      throw new RealmError(
        `Invalid 'label' attribute on <RuleLink> in ${sourceName}: expected a non-empty string`,
        { fields: { file: sourceName, tag: tagName } }
      );
    }
    ruleLinks.add(parsed.data);
    const label =
      labelVal ??
      options.resolveRuleName?.(parsed.data) ??
      humanizeSlug(parsed.data);
    return options.linkFormat === "rule-uri"
      ? `[${label}](rule:${parsed.data})`
      : `**${label}**`;
  }

  if (tagName === "SourceList") {
    assertAllowedAttrs(attrs, ["sources", "errata"], tagName, sourceName);
    const parsedSources = SourcesListSchema.safeParse(attrs.get("sources"));
    if (!parsedSources.success) {
      throw new RealmError(
        `Invalid 'sources' attribute on <SourceList> in ${sourceName}`,
        { fields: { file: sourceName, error: parsedSources.error.message } }
      );
    }
    const rawErrata = attrs.get("errata");
    let validatedErrata: ErrataNote[] | undefined;
    if (rawErrata !== undefined) {
      const parsedErrata = ErrataListSchema.safeParse(rawErrata);
      if (!parsedErrata.success) {
        throw new RealmError(
          `Invalid 'errata' attribute on <SourceList> in ${sourceName}`,
          { fields: { file: sourceName, error: parsedErrata.error.message } }
        );
      }
      validatedErrata = parsedErrata.data;
    }
    return formatSourceList(parsedSources.data, validatedErrata);
  }

  if (tagName === "RatingList") {
    assertAllowedAttrs(attrs, ["ratings"], tagName, sourceName);
    const parsedRatings = RatingListSchema.safeParse(attrs.get("ratings"));
    if (!parsedRatings.success) {
      throw new RealmError(
        `Invalid 'ratings' attribute on <RatingList> in ${sourceName}`,
        { fields: { file: sourceName, error: parsedRatings.error.message } }
      );
    }
    return formatRatingList(parsedRatings.data, options.linkFormat);
  }

  assertAllowedAttrs(attrs, ["type", "title"], tagName, sourceName);
  const calloutType = attrs.get("type");
  if (typeof calloutType !== "string" || !CALLOUT_TYPES.has(calloutType)) {
    throw new RealmError(
      `Invalid 'type' attribute on <Callout> in ${sourceName}: expected 'note', 'tip', or 'caution'`,
      { fields: { file: sourceName, tag: tagName } }
    );
  }
  const titleVal = attrs.get("title");
  if (titleVal !== undefined && typeof titleVal !== "string") {
    throw new RealmError(
      `Invalid 'title' attribute on <Callout> in ${sourceName}: expected a string`,
      { fields: { file: sourceName, tag: tagName } }
    );
  }
  return formatCallout(calloutType, titleVal, innerMarkdown);
}
