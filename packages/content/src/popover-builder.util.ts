/**
 * Builds atomic `RulePopoverPayload` DTOs for interactive UI consumers
 * (web hover popovers, API endpoints, and Discord reference lookups).
 *
 * @packageDocumentation
 */

import {
  RuleKind,
  RuleOriginKind,
  RulePopoverMode,
  RulePopoverPayloadSchema,
} from "@realm/common";
import type {
  RuleDefinitionData,
  RuleDefinitionEntry,
  RulePopoverFact,
  RulePopoverPayload,
  RulePopoverPreview,
  RuleSlug,
} from "@realm/common";
import {
  formatRuleDotRange,
  formatRuleDots,
  formatRuleLabel,
  formatSourceCitation,
  formatV5Cost,
  getRuleKindLabel,
} from "./rule-format.util";

/**
 * Optional configuration controlling how `buildRulePopover` enriches previews
 * and related slug lists.
 */
export interface BuildRulePopoverOptions {
  /** Explicit pre-computed related rule slugs (defaults to slugs extracted from mechanics). */
  relatedSlugs?: readonly RuleSlug[];
  /** Optional resolver mapping canonical slugs to human-readable rule names. */
  resolveRuleName?: (slug: RuleSlug) => string | undefined;
}

/** Rule kinds whose full body is long or composite and should preview `## Overview` only. */
const SUMMARY_POPOVER_KINDS: ReadonlySet<RuleKind> = new Set<RuleKind>([
  RuleKind.RuleSystem,
  RuleKind.V5Clan,
  RuleKind.V5Discipline,
  RuleKind.V5Loresheet,
]);

/** Matches the leading `## Overview` heading removed in `full` popover mode. */
const LEADING_OVERVIEW_HEADING_REGEX = /^## Overview\s*\n+/i;

/** Extracts the body content directly under `## Overview` for `summary` popovers. */
const OVERVIEW_SECTION_REGEX = /^## Overview\s*\n+([\s\S]*?)(?=\n## |\s*$)/m;

/** Resolves a slug to a human-readable name, falling back to Title Case of its final segment. */
function displaySlugName(
  slug: RuleSlug,
  resolveRuleName?: (slug: RuleSlug) => string | undefined
): string {
  const resolved = resolveRuleName?.(slug)?.trim();
  if (resolved) return resolved;
  const parts = slug.split(":");
  return formatRuleLabel(parts[parts.length - 1] ?? slug);
}

/**
 * Strips the trailing `## Sources` section and projects either the concise
 * `## Overview` excerpt (`summary` mode) or the full rule body (`full` mode).
 */
function buildPreviewBody(
  bodyMarkdown: string,
  fallbackSummary: string,
  mode: RulePopoverMode
): { bodyMarkdown: string; truncated: boolean } {
  const normalized = bodyMarkdown.replace(/\r\n/g, "\n");
  const withoutSources = normalized.split(/\n## Sources\b/)[0]?.trim() ?? "";

  if (mode === RulePopoverMode.Summary) {
    const match = OVERVIEW_SECTION_REGEX.exec(withoutSources);
    const overview = match?.[1]?.trim();
    return {
      bodyMarkdown:
        overview && overview.length > 0 ? overview : fallbackSummary,
      truncated: true,
    };
  }

  const fullBody = withoutSources
    .replace(LEADING_OVERVIEW_HEADING_REGEX, "")
    .trim();
  return {
    bodyMarkdown: fullBody.length > 0 ? fullBody : fallbackSummary,
    truncated: false,
  };
}

/** Builds the primary citation footer label with a compact overflow indicator. */
function buildSourceLabel(definition: RuleDefinitionData): string {
  const primary = formatSourceCitation(definition.sources[0]);
  const extraCount = definition.sources.length - 1;
  const raw = extraCount > 0 ? `${primary} (+${extraCount} more)` : primary;
  return raw.length > 200 ? `${raw.slice(0, 197)}...` : raw;
}

/** Clamps a fact value string to the schema's 300-character limit. */
function clampFactValue(value: string): string {
  return value.length > 300 ? `${value.slice(0, 297)}...` : value;
}

/**
 * Derives high-signal popover badges and key-value facts strictly from typed
 * `definition.mechanics` fields so no consumer duplicates extraction logic.
 */
function buildPreviewMeta(
  definition: RuleDefinitionData,
  resolveRuleName?: (slug: RuleSlug) => string | undefined
): { badges: string[]; facts: RulePopoverFact[] } {
  const badges: string[] = [];
  const facts: RulePopoverFact[] = [];
  const addFact = (label: string, value: string): void => {
    const trimmed = value.trim();
    if (trimmed) facts.push({ label, value: clampFactValue(trimmed) });
  };
  const joinSlugs = (slugs: readonly RuleSlug[]): string =>
    slugs.map((s) => displaySlugName(s, resolveRuleName)).join(", ");

  switch (definition.kind) {
    case RuleKind.Wod5Attribute:
      badges.push(formatRuleLabel(definition.mechanics.category));
      break;

    case RuleKind.Wod5Skill:
      badges.push(formatRuleLabel(definition.mechanics.category));
      if (definition.mechanics.requiresSpecialty) {
        badges.push("Specialty Required");
      }
      break;

    case RuleKind.V5Discipline:
      badges.push(formatRuleLabel(definition.mechanics.category));
      badges.push(
        `${formatRuleLabel(definition.mechanics.masqueradeThreat)} Threat`
      );
      if (definition.mechanics.resonance.length > 0) {
        addFact("Resonance", definition.mechanics.resonance.join(", "));
      }
      if (definition.mechanics.clans.length > 0) {
        addFact("Clans", joinSlugs(definition.mechanics.clans));
      }
      break;

    case RuleKind.V5Clan:
      if (definition.mechanics.classification !== "clan") {
        badges.push(formatRuleLabel(definition.mechanics.classification));
      }
      if (definition.mechanics.disciplines.length > 0) {
        addFact("Disciplines", joinSlugs(definition.mechanics.disciplines));
      }
      if (definition.mechanics.primaryBane) {
        addFact(
          "Primary Bane",
          displaySlugName(definition.mechanics.primaryBane, resolveRuleName)
        );
      }
      if (definition.mechanics.compulsion) {
        addFact(
          "Compulsion",
          displaySlugName(definition.mechanics.compulsion, resolveRuleName)
        );
      }
      break;

    case RuleKind.V5Loresheet:
      if (definition.mechanics.clans.length > 0) {
        addFact("Clans", joinSlugs(definition.mechanics.clans));
      }
      addFact(
        "Tiers",
        definition.mechanics.tiers.length === 5
          ? "1–5 dots"
          : `${definition.mechanics.tiers.length} tiers`
      );
      break;

    case RuleKind.V5Power:
      badges.push(`Level ${definition.mechanics.level}`);
      badges.push(formatV5Cost(definition.mechanics.cost));
      if (definition.mechanics.passive) {
        badges.push("Passive");
      }
      addFact(
        "Discipline",
        displaySlugName(definition.mechanics.discipline, resolveRuleName)
      );
      if (definition.mechanics.amalgam) {
        addFact(
          "Amalgam",
          `${displaySlugName(definition.mechanics.amalgam.discipline, resolveRuleName)} ${definition.mechanics.amalgam.level}`
        );
      }
      break;

    case RuleKind.V5Ritual:
    case RuleKind.V5Ceremony:
    case RuleKind.V5Formula:
      badges.push(`Level ${definition.mechanics.level}`);
      badges.push(formatV5Cost(definition.mechanics.cost));
      break;

    case RuleKind.V5Bane:
      badges.push(formatRuleLabel(definition.mechanics.variant));
      addFact(
        "Clan",
        displaySlugName(definition.mechanics.clan, resolveRuleName)
      );
      break;

    case RuleKind.V5Compulsion:
      if (definition.mechanics.clan) {
        addFact(
          "Clan",
          displaySlugName(definition.mechanics.clan, resolveRuleName)
        );
      } else {
        addFact("Scope", "Universal");
      }
      break;

    case RuleKind.V5PredatorType:
      if (definition.mechanics.huntingPool.attacker.length > 0) {
        badges.push(definition.mechanics.huntingPool.attacker.join(" + "));
      }
      break;

    case RuleKind.V5Merit:
    case RuleKind.V5Flaw:
    case RuleKind.V5Background: {
      const dotRange = formatRuleDotRange(definition.mechanics.dots);
      if (dotRange) badges.push(dotRange);
      if (definition.mechanics.repeatable) badges.push("Repeatable");
      break;
    }

    case RuleKind.V5LoresheetTier:
      badges.push(formatRuleDots(definition.mechanics.level));
      addFact(
        "Loresheet",
        displaySlugName(definition.mechanics.loresheet, resolveRuleName)
      );
      break;

    case RuleKind.RuleSystem:
      break;
  }

  return {
    badges: badges.map((b) => (b.length > 80 ? `${b.slice(0, 77)}...` : b)),
    facts,
  };
}

/**
 * Extracts all canonical rule slugs directly referenced by a `RuleDefinitionData`
 * mechanics block without re-parsing the Markdown body.
 */
function extractSlugsFromDefinition(
  definition: RuleDefinitionEntry["definition"]
): RuleSlug[] {
  const slugs = new Set<RuleSlug>();
  const { mechanics, slug: selfSlug } = definition;

  if ("disciplines" in mechanics) {
    for (const s of mechanics.disciplines) slugs.add(s);
  }
  if ("discipline" in mechanics) {
    slugs.add(mechanics.discipline);
  }
  if ("disciplineChoices" in mechanics) {
    for (const s of mechanics.disciplineChoices) slugs.add(s);
  }
  if ("primaryBane" in mechanics && mechanics.primaryBane) {
    slugs.add(mechanics.primaryBane);
  }
  if ("variantBanes" in mechanics) {
    for (const s of mechanics.variantBanes) slugs.add(s);
  }
  if ("compulsion" in mechanics && mechanics.compulsion) {
    slugs.add(mechanics.compulsion);
  }
  if ("clan" in mechanics && mechanics.clan) {
    slugs.add(mechanics.clan);
  }
  if ("clans" in mechanics) {
    for (const s of mechanics.clans) slugs.add(s);
  }
  if ("amalgam" in mechanics && mechanics.amalgam) {
    slugs.add(mechanics.amalgam.discipline);
  }
  if ("prerequisites" in mechanics) {
    for (const s of mechanics.prerequisites) slugs.add(s);
  }
  if ("prerequisitePower" in mechanics) {
    slugs.add(mechanics.prerequisitePower);
  }
  if ("counterfeitPower" in mechanics && mechanics.counterfeitPower) {
    slugs.add(mechanics.counterfeitPower);
  }
  if ("grantsAdvantages" in mechanics) {
    for (const g of mechanics.grantsAdvantages) slugs.add(g.slug);
  }
  if ("grantsFlaws" in mechanics) {
    for (const g of mechanics.grantsFlaws) slugs.add(g.slug);
  }
  if ("mutuallyExclusiveWith" in mechanics) {
    for (const s of mechanics.mutuallyExclusiveWith) slugs.add(s);
  }
  if ("loresheet" in mechanics) {
    slugs.add(mechanics.loresheet);
  }
  if ("tiers" in mechanics) {
    for (const s of mechanics.tiers) slugs.add(s);
  }
  if ("relatedRules" in mechanics) {
    for (const s of mechanics.relatedRules) slugs.add(s);
  }

  slugs.delete(selfSlug);
  return Array.from(slugs);
}

/**
 * Constructs a validated `RulePopoverPayload` (including its unified `preview`
 * projection) from any resolved `RuleDefinitionEntry` (official or custom).
 *
 * @param entry - Resolved rule definition entry (official or custom)
 * @param optionsOrRelatedSlugs - Optional options object or legacy related slug array
 * @returns Strictly validated `RulePopoverPayload`
 */
export function buildRulePopover(
  entry: RuleDefinitionEntry,
  optionsOrRelatedSlugs?: BuildRulePopoverOptions | readonly RuleSlug[]
): RulePopoverPayload {
  const options: BuildRulePopoverOptions = Array.isArray(optionsOrRelatedSlugs)
    ? { relatedSlugs: optionsOrRelatedSlugs }
    : ((optionsOrRelatedSlugs as BuildRulePopoverOptions | undefined) ?? {});

  const uniqueRelated = new Set<RuleSlug>(
    options.relatedSlugs ?? extractSlugsFromDefinition(entry.definition)
  );
  uniqueRelated.delete(entry.definition.slug);

  const mode = SUMMARY_POPOVER_KINDS.has(entry.definition.kind)
    ? RulePopoverMode.Summary
    : RulePopoverMode.Full;
  const { bodyMarkdown, truncated } = buildPreviewBody(
    entry.bodyMarkdown,
    entry.definition.summary,
    mode
  );
  const { badges, facts } = buildPreviewMeta(
    entry.definition,
    options.resolveRuleName
  );

  const preview: RulePopoverPreview = {
    mode,
    kindLabel: getRuleKindLabel(entry.definition.kind),
    badges,
    facts,
    bodyMarkdown,
    sourceLabel: buildSourceLabel(entry.definition),
    truncated,
  };

  const payload = {
    origin: entry.origin ?? RuleOriginKind.Official,
    definition: entry.definition,
    bodyMarkdown: entry.bodyMarkdown,
    preview,
    ...(entry.canonicalPath !== undefined
      ? { canonicalPath: entry.canonicalPath }
      : {}),
    relatedSlugs: Array.from(uniqueRelated),
  };

  return RulePopoverPayloadSchema.parse(payload);
}
