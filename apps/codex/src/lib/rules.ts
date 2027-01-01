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
  RuleDefinitionEntry,
  RulePopoverPayload,
  RuleSlug,
} from "@realm/common";
import { GameEdition, RuleKind } from "@realm/common";
import {
  formatDicePool,
  formatRuleDotRange as formatDotRange,
  formatRuleDots as formatDots,
  formatRuleLabel as formatLabel,
  formatSourceCitation as formatSource,
  formatV5Cost as formatCost,
  getRuleKindLabel,
  shiftMarkdownHeadings,
  StaticRuleDefinitionProvider,
} from "@realm/content";

/** Grouped rule entries keyed by normalized group identifier (for hub pages). */
export interface RelatedRuleGroup {
  /** Raw group identifier (e.g. `"feeding"`, `"bonding"`, `"other"`). */
  key: string;
  /** Human-readable group title. */
  label: string;
  /** Alphabetically sorted entries belonging to the group. */
  entries: RuleDefinitionEntry[];
}

/** Background rule paired with its matching merits and flaws. */
export interface BackgroundGroup {
  /** Parent `v5:background` entry. */
  background: RuleDefinitionEntry;
  /** Matching `v5:merit` entries where `mechanics.group` equals the background key. */
  merits: RuleDefinitionEntry[];
  /** Matching `v5:flaw` entries where `mechanics.group` equals the background key. */
  flaws: RuleDefinitionEntry[];
}

/** Aggregated coterie rule entry and coterie-scoped merits and flaws. */
export interface CoterieRules {
  /** Core `v5:coterie` overview rule entry when compiled. */
  coreRule: RuleDefinitionEntry | null;
  /** Shared coterie merits (`group === "coterie"`). */
  coterieMerits: RuleDefinitionEntry[];
  /** Clan-specific coterie merits (`group === "clan-coterie"`). */
  clanCoterieMerits: RuleDefinitionEntry[];
  /** Coterie and clan-coterie flaws. */
  coterieFlaws: RuleDefinitionEntry[];
}

/** Maps game prefix segments (`v5`, `5th`, `w5`, `h5`, ...) to Codex URL prefixes. */
const GAME_ROUTE_PREFIX: Readonly<Record<string, string>> = {
  "5th": "5th",
  v5: "v5",
  w5: "w5",
  h5: "h5",
  v20: "v20",
  w20: "w20",
  m20: "m20",
  vtr: "vtr",
  wtf: "wtf",
  mta: "mta",
};

/** Maps canonical slug entity segments to pluralized Codex route directories. */
const ENTITY_ROUTE_SEGMENT: Readonly<Record<string, string>> = {
  attribute: "attributes",
  skill: "skills",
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
  rule: "",
  system: "",
};

/** Maps each `RuleKind` to its curated V5 directory hub path. */
const V5_CATEGORY_HUB_PATHS: Readonly<Record<RuleKind, string>> = {
  [RuleKind.Wod5Attribute]: "/5th/attributes/",
  [RuleKind.Wod5Skill]: "/5th/skills/",
  [RuleKind.V5Clan]: "/v5/clans/",
  [RuleKind.V5Bane]: "/v5/banes/",
  [RuleKind.V5Compulsion]: "/v5/compulsions/",
  [RuleKind.V5Discipline]: "/v5/disciplines/",
  [RuleKind.V5Power]: "/v5/disciplines/",
  [RuleKind.V5Ritual]: "/v5/rituals/",
  [RuleKind.V5Ceremony]: "/v5/ceremonies/",
  [RuleKind.V5Formula]: "/v5/formulae/",
  [RuleKind.V5PredatorType]: "/v5/predator-types/",
  [RuleKind.V5Merit]: "/v5/merits/",
  [RuleKind.V5Flaw]: "/v5/flaws/",
  [RuleKind.V5Background]: "/v5/backgrounds/",
  [RuleKind.V5Loresheet]: "/v5/loresheets/",
  [RuleKind.V5LoresheetTier]: "/v5/loresheets/",
  [RuleKind.RuleSystem]: "/v5/rules/",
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
    if (existsSync(resolve(candidate, "5th.json"))) return candidate;
  }
  return undefined;
}

/** Reads `mechanics.group` from trait-like V5 entries (`merit`, `flaw`, `background`). */
function getTraitGroup(entry: RuleDefinitionEntry): string | undefined {
  const { kind, mechanics } = entry.definition;
  if (
    kind === RuleKind.V5Merit ||
    kind === RuleKind.V5Flaw ||
    kind === RuleKind.V5Background
  ) {
    return mechanics.group;
  }
  return undefined;
}

/** Shared static rule provider reused across all Codex page builds. */
const generatedDir = resolveGeneratedDir();
const ruleProvider = new StaticRuleDefinitionProvider(
  generatedDir ? { generatedDir } : {}
);

export {
  formatCost,
  formatDicePool,
  formatDotRange,
  formatDots,
  formatLabel,
  formatSource,
  getRuleKindLabel,
  shiftMarkdownHeadings,
};

/**
 * Maps any canonical `RuleSlug` to its full Codex URL with leading and trailing slashes.
 *
 * @param slug - Canonical lowercase colon-separated rule slug
 * @returns Absolute site path ending with `/`
 */
export function ruleSlugToPath(slug: RuleSlug): string {
  const parts = slug.split(":");
  const game = parts[0] ?? "v5";
  const gamePrefix = GAME_ROUTE_PREFIX[game] ?? game;
  // 2-segment category overview slugs map directly to their Starlight hub page.
  if (parts.length === 2) {
    return `/${gamePrefix}/${parts[1]}/`;
  }
  const entity = parts[1] ?? "rule";
  const rest = parts.slice(2);
  const entitySegment = ENTITY_ROUTE_SEGMENT[entity] ?? `${entity}s`;
  // System rules omit the redundant `/rules/` segment (e.g. `v5:rule:ghouls` -> `/v5/ghouls/`).
  if (!entitySegment) {
    return `/${gamePrefix}/${rest.join("/")}/`;
  }
  return `/${gamePrefix}/${entitySegment}/${rest.join("/")}/`;
}

/**
 * Maps a V5 `RuleSlug` to the catch-all param for `src/pages/v5/[...slug].astro`.
 *
 * @param slug - Canonical V5 rule slug (must start with `v5:`)
 * @returns Relative route param without leading or trailing slashes
 */
export function ruleSlugToV5RouteParam(slug: RuleSlug): string {
  return ruleSlugToPath(slug)
    .replace(/^\/v5\//, "")
    .replace(/\/$/, "");
}

/**
 * Maps a 5th-edition shared `RuleSlug` to the catch-all param for
 * `src/pages/5th/[...slug].astro`.
 *
 * @param slug - Canonical 5th-edition shared rule slug (must start with `5th:`)
 * @returns Relative route param without leading or trailing slashes
 */
export function ruleSlugTo5thSharedRouteParam(slug: RuleSlug): string {
  return ruleSlugToPath(slug)
    .replace(/^\/5th\//, "")
    .replace(/\/$/, "");
}

/** Returns the curated V5 hub page URL associated with a `RuleKind`. */
export function getV5CategoryHubPath(kind: RuleKind): string {
  return V5_CATEGORY_HUB_PATHS[kind];
}

/** Fetches a validated atomic popover payload for a single canonical slug. */
export async function getRulePopover(
  slug: RuleSlug
): Promise<RulePopoverPayload | null> {
  return ruleProvider.getPopover(slug);
}

/** Lists validated atomic popover payloads for all compiled official rules. */
export async function getAllRulePopovers(): Promise<RulePopoverPayload[]> {
  const summaries = await ruleProvider.listCatalog();
  const payloads: RulePopoverPayload[] = [];
  for (const summary of summaries) {
    const popover = await ruleProvider.getPopover(summary.slug);
    if (popover) payloads.push(popover);
  }
  return payloads;
}

/** Fetches a single rule entry by canonical slug. */
export async function getRuleEntry(
  slug: RuleSlug
): Promise<RuleDefinitionEntry | null> {
  return ruleProvider.getBySlug(slug);
}

/** Batch-fetches rule entries preserving requested slug order and omitting misses. */
export async function getRuleEntries(
  slugs: readonly RuleSlug[]
): Promise<RuleDefinitionEntry[]> {
  const map = await ruleProvider.getManyBySlugs(slugs);
  const entries: RuleDefinitionEntry[] = [];
  for (const slug of slugs) {
    const entry = map.get(slug);
    if (entry) entries.push(entry);
  }
  return entries;
}

/** Lists 5th-edition entries filtered strictly by slug prefix, sorted by name. */
async function listFifthByPrefix(
  prefix: "v5:" | "5th:",
  kind?: RuleKind
): Promise<RuleDefinitionEntry[]> {
  const summaries = await ruleProvider.listCatalog({
    edition: GameEdition.Fifth,
    ...(kind ? { kind } : {}),
  });
  const matching = summaries
    .filter((summary) => summary.slug.startsWith(prefix))
    .map((summary) => summary.slug);
  const entries = await getRuleEntries(matching);
  return entries.sort((a, b) =>
    a.definition.name.localeCompare(b.definition.name)
  );
}

/**
 * Lists all V5 rule entries (`v5:*` slugs only), optionally filtered by `RuleKind`.
 * Prevents W5/H5 and shared `5th:*` entries from bleeding into V5 routes.
 *
 * @param kind - Optional rule kind filter
 * @returns Sorted array of V5 `RuleDefinitionEntry` records
 */
export async function getV5Rules(
  kind?: RuleKind
): Promise<RuleDefinitionEntry[]> {
  return listFifthByPrefix("v5:", kind);
}

/**
 * Lists all edition-shared 5th-edition rule entries (`5th:*` slugs only, such as
 * attributes and skills), optionally filtered by `RuleKind`.
 *
 * @param kind - Optional rule kind filter
 * @returns Sorted array of shared `5th:*` `RuleDefinitionEntry` records
 */
export async function get5thSharedRules(
  kind?: RuleKind
): Promise<RuleDefinitionEntry[]> {
  return listFifthByPrefix("5th:", kind);
}

/**
 * Lists all V5 Discipline Powers belonging to a Discipline slug, sorted by level then name.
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

/** Computes item counts per `RuleKind` across all currently compiled V5 rules. */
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
 * Groups trait entries by `mechanics.group` (defaulting to `"other"`), sorted
 * alphabetically with `"other"` placed last.
 *
 * @param entries - Rule entries to bucket
 * @returns Ordered list of grouped entry buckets
 */
export function formatRelatedGroups(
  entries: readonly RuleDefinitionEntry[]
): RelatedRuleGroup[] {
  const buckets = new Map<string, RuleDefinitionEntry[]>();
  for (const entry of entries) {
    const key = getTraitGroup(entry) ?? "other";
    const list = buckets.get(key) ?? [];
    list.push(entry);
    buckets.set(key, list);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => {
      if (a === "other" && b !== "other") return 1;
      if (b === "other" && a !== "other") return -1;
      return a.localeCompare(b);
    })
    .map(([key, list]) => ({
      key,
      label: formatLabel(key),
      entries: list.sort((x, y) =>
        x.definition.name.localeCompare(y.definition.name)
      ),
    }));
}

/**
 * Returns every V5 Background paired with its matching Merit and Flaw entries
 * (`mechanics.group` equal to the background slug's final segment).
 */
export async function getBackgroundGroups(): Promise<BackgroundGroup[]> {
  const [backgrounds, merits, flaws] = await Promise.all([
    getV5Rules(RuleKind.V5Background),
    getV5Rules(RuleKind.V5Merit),
    getV5Rules(RuleKind.V5Flaw),
  ]);
  return backgrounds.map((background) => {
    const key = background.definition.slug.split(":")[2] ?? "";
    return {
      background,
      merits: merits.filter((entry) => getTraitGroup(entry) === key),
      flaws: flaws.filter((entry) => getTraitGroup(entry) === key),
    };
  });
}

/**
 * Returns the core coterie system rule plus all coterie and clan-coterie merits and flaws.
 */
export async function getCoterieRules(): Promise<CoterieRules> {
  const [coreRule, merits, flaws] = await Promise.all([
    getRuleEntry("v5:coterie"),
    getV5Rules(RuleKind.V5Merit),
    getV5Rules(RuleKind.V5Flaw),
  ]);
  return {
    coreRule,
    coterieMerits: merits.filter((e) => getTraitGroup(e) === "coterie"),
    clanCoterieMerits: merits.filter(
      (e) => getTraitGroup(e) === "clan-coterie"
    ),
    coterieFlaws: flaws.filter((e) => {
      const g = getTraitGroup(e);
      return g === "coterie" || g === "clan-coterie";
    }),
  };
}
