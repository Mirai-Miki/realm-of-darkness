/**
 * Codex data-loading helpers, canonical URL mappers, and mechanical formatters
 * backed by precompiled `@realm/content` JSON shards via `StaticRuleDefinitionProvider`.
 *
 * Keeps all routing and presentation decisions inside `apps/codex` while reading
 * strictly validated rule definitions from `@realm/content` and `@realm/common`.
 *
 * @packageDocumentation
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type {
  DicePoolSpecData,
  RuleDefinitionEntry,
  RuleSlug,
  SourceCitation,
  V5CostData,
} from "@realm/common";
import { GameEdition, RuleKind, V5CostKind } from "@realm/common";
import {
  shiftMarkdownHeadings,
  StaticRuleDefinitionProvider,
} from "@realm/content";

/** Maps game prefix segments (`v5`, `w5`, `h5`, ...) to Codex URL prefixes. */
const GAME_ROUTE_PREFIX: Readonly<Record<string, string>> = {
  v5: "5th/v5",
  w5: "5th/w5",
  h5: "5th/h5",
  v20: "20th/v20",
  w20: "20th/w20",
  m20: "20th/m20",
  vtr: "cod/vtr",
  wtf: "cod/wtf",
  mta: "cod/mta",
};

/** Maps canonical slug entity segments to pluralized Codex route directories. */
const ENTITY_ROUTE_SEGMENT: Readonly<Record<string, string>> = {
  clan: "clans",
  bane: "banes",
  compulsion: "compulsions",
  discipline: "disciplines",
  power: "powers",
  ritual: "rituals",
  ceremony: "ceremonies",
  formula: "formulae",
  "predator-type": "predator-types",
  merit: "merits",
  flaw: "flaws",
  background: "backgrounds",
  loresheet: "loresheets",
  "loresheet-tier": "loresheet-tiers",
  rule: "rules",
  system: "rules",
  effect: "effects",
};

/** Human-readable display labels for each V5 `RuleKind`. */
const RULE_KIND_LABELS: Readonly<Record<RuleKind, string>> = {
  [RuleKind.V5Clan]: "Clan",
  [RuleKind.V5Bane]: "Bane",
  [RuleKind.V5Compulsion]: "Compulsion",
  [RuleKind.V5Discipline]: "Discipline",
  [RuleKind.V5Power]: "Power",
  [RuleKind.V5Ritual]: "Ritual",
  [RuleKind.V5Ceremony]: "Ceremony",
  [RuleKind.V5Formula]: "Formula",
  [RuleKind.V5PredatorType]: "Predator Type",
  [RuleKind.V5Merit]: "Merit",
  [RuleKind.V5Flaw]: "Flaw",
  [RuleKind.V5Background]: "Background",
  [RuleKind.V5Loresheet]: "Loresheet",
  [RuleKind.V5LoresheetTier]: "Loresheet Tier",
  [RuleKind.RuleSystem]: "System Rule",
  [RuleKind.RuleEffect]: "Effect",
};

/** Maps each `RuleKind` to its curated V5 directory hub path. */
const V5_CATEGORY_HUB_PATHS: Readonly<Record<RuleKind, string>> = {
  [RuleKind.V5Clan]: "/5th/v5/clans/",
  [RuleKind.V5Bane]: "/5th/v5/banes/",
  [RuleKind.V5Compulsion]: "/5th/v5/compulsions/",
  [RuleKind.V5Discipline]: "/5th/v5/disciplines/",
  [RuleKind.V5Power]: "/5th/v5/disciplines/",
  [RuleKind.V5Ritual]: "/5th/v5/rituals/",
  [RuleKind.V5Ceremony]: "/5th/v5/ceremonies/",
  [RuleKind.V5Formula]: "/5th/v5/formulae/",
  [RuleKind.V5PredatorType]: "/5th/v5/predator-types/",
  [RuleKind.V5Merit]: "/5th/v5/merits/",
  [RuleKind.V5Flaw]: "/5th/v5/flaws/",
  [RuleKind.V5Background]: "/5th/v5/backgrounds/",
  [RuleKind.V5Loresheet]: "/5th/v5/loresheets/",
  [RuleKind.V5LoresheetTier]: "/5th/v5/loresheets/",
  [RuleKind.RuleSystem]: "/5th/v5/rules/",
  [RuleKind.RuleEffect]: "/5th/v5/effects/",
};

/**
 * Resolves `packages/content/dist/generated` reliably whether Vite bundles
 * `@realm/content` or leaves it externalized during `astro build`.
 */
function resolveGeneratedDir(): string | undefined {
  const candidates = [
    resolve(process.cwd(), "../../packages/content/dist/generated"),
    resolve(process.cwd(), "packages/content/dist/generated"),
  ];
  for (const candidate of candidates) {
    if (existsSync(resolve(candidate, "5th.json"))) {
      return candidate;
    }
  }
  return undefined;
}

/** Shared static rule provider reused across all Codex page builds. */
const generatedDir = resolveGeneratedDir();
const ruleProvider = new StaticRuleDefinitionProvider(
  generatedDir ? { generatedDir } : {}
);

export { shiftMarkdownHeadings };

/**
 * Maps any canonical `RuleSlug` to its full Codex URL with leading and trailing slashes.
 *
 * Examples:
 * - `v5:clan:toreador` → `/5th/v5/clans/toreador/`
 * - `v5:power:celerity:fleetness` → `/5th/v5/powers/celerity/fleetness/`
 * - `v5:loresheet-tier:descendant-of-helena:tier-1` → `/5th/v5/loresheet-tiers/descendant-of-helena/tier-1/`
 *
 * @param slug - Canonical lowercase colon-separated rule slug
 * @returns Absolute site path ending with `/`
 */
export function ruleSlugToPath(slug: RuleSlug): string {
  const parts = slug.split(":");
  const game = parts[0] ?? "v5";
  const entity = parts[1] ?? "rules";
  const rest = parts.slice(2);
  const gamePrefix = GAME_ROUTE_PREFIX[game] ?? `5th/${game}`;
  const entitySegment = ENTITY_ROUTE_SEGMENT[entity] ?? `${entity}s`;
  return `/${gamePrefix}/${entitySegment}/${rest.join("/")}/`;
}

/**
 * Maps a V5 `RuleSlug` to the relative catch-all route parameter consumed by
 * `apps/codex/src/pages/5th/v5/[...slug].astro`.
 *
 * @param slug - Canonical V5 rule slug (must start with `v5:`)
 * @returns Relative route param without leading or trailing slashes
 */
export function ruleSlugToV5RouteParam(slug: RuleSlug): string {
  return ruleSlugToPath(slug)
    .replace(/^\/5th\/v5\//, "")
    .replace(/\/$/, "");
}

/**
 * Returns the display label for a `RuleKind`.
 *
 * @param kind - Rule kind discriminator
 * @returns Human-readable singular label
 */
export function getRuleKindLabel(kind: RuleKind): string {
  return RULE_KIND_LABELS[kind];
}

/**
 * Returns the curated V5 hub page URL associated with a `RuleKind`.
 *
 * @param kind - Rule kind discriminator
 * @returns Site path to the matching V5 directory page
 */
export function getV5CategoryHubPath(kind: RuleKind): string {
  return V5_CATEGORY_HUB_PATHS[kind];
}

/**
 * Fetches a single rule entry by canonical slug.
 *
 * @param slug - Canonical rule slug
 * @returns Resolved `RuleDefinitionEntry`, or `null` when missing
 */
export async function getRuleEntry(
  slug: RuleSlug
): Promise<RuleDefinitionEntry | null> {
  return ruleProvider.getBySlug(slug);
}

/**
 * Batch-fetches rule entries preserving the requested slug order and omitting misses.
 *
 * @param slugs - Ordered list of canonical rule slugs
 * @returns Resolved rule entries in matching order
 */
export async function getRuleEntries(
  slugs: readonly RuleSlug[]
): Promise<RuleDefinitionEntry[]> {
  const map = await ruleProvider.getManyBySlugs(slugs);
  const entries: RuleDefinitionEntry[] = [];
  for (const slug of slugs) {
    const entry = map.get(slug);
    if (entry) {
      entries.push(entry);
    }
  }
  return entries;
}

/**
 * Lists all V5 rule entries (`v5:*` slugs under 5th Edition), optionally filtered
 * by `RuleKind`, sorted alphabetically by display name.
 *
 * Filtering on the `v5:` slug prefix prevents W5/H5 5th-edition entries (such as
 * `w5:effect:crinos-form`) from leaking into V5 directories or routes.
 *
 * @param kind - Optional rule kind filter
 * @returns Sorted array of V5 `RuleDefinitionEntry` records
 */
export async function getV5Rules(
  kind?: RuleKind
): Promise<RuleDefinitionEntry[]> {
  const summaries = await ruleProvider.listCatalog({
    edition: GameEdition.Fifth,
    ...(kind ? { kind } : {}),
  });
  const v5Slugs = summaries
    .filter((summary) => summary.slug.startsWith("v5:"))
    .map((summary) => summary.slug);

  const entries = await getRuleEntries(v5Slugs);
  return entries.sort((a, b) =>
    a.definition.name.localeCompare(b.definition.name)
  );
}

/**
 * Lists all V5 Discipline Powers belonging to a given Discipline slug,
 * sorted by level (1–5) and then alphabetically by name.
 *
 * @param disciplineSlug - Canonical V5 discipline slug
 * @returns Ordered power entries belonging to that discipline
 */
export async function getV5PowersByDiscipline(
  disciplineSlug: RuleSlug
): Promise<RuleDefinitionEntry[]> {
  const allPowers = await getV5Rules(RuleKind.V5Power);
  return allPowers
    .filter(
      (entry) =>
        entry.definition.kind === RuleKind.V5Power &&
        entry.definition.mechanics.discipline === disciplineSlug
    )
    .sort((a, b) => {
      const levelA =
        a.definition.kind === RuleKind.V5Power
          ? a.definition.mechanics.level
          : 0;
      const levelB =
        b.definition.kind === RuleKind.V5Power
          ? b.definition.mechanics.level
          : 0;
      return (
        levelA - levelB || a.definition.name.localeCompare(b.definition.name)
      );
    });
}

/**
 * Computes item counts per `RuleKind` across all currently compiled V5 rules.
 *
 * @returns Map of `RuleKind` string keys to compiled entry counts
 */
export async function getV5CatalogCounts(): Promise<Record<string, number>> {
  const allV5 = await getV5Rules();
  const counts: Record<string, number> = {};
  for (const entry of allV5) {
    const k = entry.definition.kind;
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

/**
 * Formats a V5 dot rating (1–5) as solid bullet dots (`•`..`•••••`).
 *
 * @param count - Dot rating integer
 * @returns Repeated bullet dot string
 */
export function formatDots(count: number): string {
  const clamped = Math.max(0, Math.min(10, Math.floor(count)));
  return "•".repeat(clamped);
}

/**
 * Formats a structured `V5CostData` payload into concise human-readable text.
 *
 * @param cost - Validated V5 activation cost DTO
 * @returns Formatted cost string
 */
export function formatCost(cost: V5CostData): string {
  const parts: string[] = [];

  if (cost.kind === V5CostKind.Free) {
    parts.push("Free");
  } else if (cost.kind === V5CostKind.Rouse) {
    const plural = cost.rouseChecks === 1 ? "Rouse Check" : "Rouse Checks";
    parts.push(`${cost.rouseChecks} ${plural}`);
  } else if (cost.kind === V5CostKind.Variable) {
    parts.push(
      cost.rouseChecks ? `Variable (${cost.rouseChecks}+ Rouse)` : "Variable"
    );
  } else {
    parts.push(
      cost.rouseChecks ? `Special (${cost.rouseChecks} Rouse)` : "Special"
    );
  }

  if (cost.kind !== V5CostKind.Free) {
    if (cost.stainOnRouseFailure) {
      parts.push("Stain risk");
    }
    if (cost.willpower) {
      parts.push(`${cost.willpower} Willpower`);
    }
  }

  if (cost.note) {
    parts.push(cost.note);
  }

  return parts.join(" · ");
}

/**
 * Formats a structured `DicePoolSpecData` payload for display in stat blocks.
 *
 * @param pool - Validated dice pool specification
 * @returns Human-readable roll string (e.g. `Dexterity + Athletics vs. Stamina + Survival (Diff 3)`)
 */
export function formatDicePool(pool: DicePoolSpecData): string {
  let text = pool.attacker.join(" + ");
  if (pool.defender && pool.defender.length > 0) {
    text += ` vs. ${pool.defender.join(" + ")}`;
  }
  if (pool.difficulty !== undefined) {
    text += ` (Difficulty ${pool.difficulty})`;
  }
  if (pool.note) {
    text += ` — ${pool.note}`;
  }
  return text;
}

/**
 * Formats a `SourceCitation` into a concise printed book reference string.
 *
 * @param source - Printed sourcebook citation
 * @returns Formatted citation string (e.g. `Core Book, pp. 90–93`)
 */
export function formatSource(source: SourceCitation): string {
  const pageSpan =
    source.pageEnd !== undefined && source.pageEnd !== source.page
      ? `pp. ${source.page}–${source.pageEnd}`
      : `p. ${source.page}`;
  const note = source.note ? ` (${source.note})` : "";
  return `${source.book}, ${pageSpan}${note}`;
}

/**
 * Converts a kebab-case or snake_case identifier into Title Case.
 *
 * @param raw - Raw enum or tag string
 * @returns Display-friendly title-cased label
 */
export function formatLabel(raw: string): string {
  return raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
