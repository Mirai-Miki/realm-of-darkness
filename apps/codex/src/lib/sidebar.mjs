// @ts-check
/**
 * Dynamic Starlight sidebar builder for the Realm of Darkness Codex.
 *
 * Reads the precompiled `@realm/content` JSON shard (`5th.json`) directly so
 * `astro.config.mjs` stays compact and avoids hardcoded rule slug lists.
 *
 * @packageDocumentation
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {{ label: string, link: string }} SidebarLink
 * @typedef {{ label: string, collapsed?: boolean, items: SidebarItem[] }} SidebarGroup
 * @typedef {SidebarLink | SidebarGroup} SidebarItem
 *
 * @typedef {Object} RuleMechanics
 * @property {string} [group]
 * @property {string} [topic]
 *
 * @typedef {Object} RuleDefinition
 * @property {string} slug
 * @property {string} name
 * @property {string} kind
 * @property {RuleMechanics} [mechanics]
 *
 * @typedef {Object} CompiledRuleEntry
 * @property {RuleDefinition} definition
 */

/** Maps canonical slug game prefixes to Codex route prefixes. */
const GAME_ROUTE_PREFIX = Object.freeze({
  "5th": "5th/shared",
  v5: "5th/v5",
});

/** Maps canonical slug entity segments to pluralized Codex route folders. */
const ENTITY_ROUTE_SEGMENT = Object.freeze({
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
  rule: "rules",
  system: "rules",
  effect: "effects",
});

/** Coterie-scoped `mechanics.group` values routed under the Coterie section. */
const COTERIE_GROUPS = new Set(["coterie", "clan-coterie"]);

/** Editorial ordering for V5 Core Dice & Tests system rules. */
const CORE_DICE_SLUGS = [
  "v5:rule:simple-tests-and-taking-half",
  "v5:rule:contests-and-conflicts",
  "v5:rule:messy-critical-and-bestial-failure",
  "v5:rule:projects-and-standard-feats",
];

/** Editorial ordering for V5 The Blood & Hunger system rules. */
const BLOOD_AND_HUNGER_SLUGS = [
  "v5:rule:hunger-and-rouse",
  "v5:rule:slaking-hunger",
  "v5:rule:blood-potency",
  "v5:rule:generation",
  "v5:rule:gifts-of-the-blood",
  "v5:rule:resonance",
  "v5:rule:blood-bonds",
  "v5:rule:ghouls",
];

/** Editorial ordering for Beast, Humanity & Progression rules plus curated indexes. */
const BEAST_AND_HUMANITY_ITEMS = [
  { slug: "v5:rule:frenzy" },
  { slug: "v5:rule:bane-fire-sunlight-stakes" },
  { label: "Banes Index", link: "/5th/v5/banes/" },
  { label: "Compulsions Index", link: "/5th/v5/compulsions/" },
  { slug: "v5:rule:convictions-and-touchstones" },
  { slug: "v5:rule:humanity-and-remorse" },
  { slug: "v5:rule:diablerie" },
  { slug: "v5:rule:experience-and-improvement" },
  { slug: "v5:rule:memoriam" },
  { slug: "v5:rule:discipline-rules" },
];

/**
 * Resolves the absolute path to `packages/content/dist/generated/5th.json`
 * regardless of whether Astro is invoked from the workspace root or `apps/codex`.
 *
 * @returns {string} Path to the compiled 5th Edition shard
 * @throws {Error} When `5th.json` cannot be located
 */
function resolveFifthShardPath() {
  const candidates = [
    fileURLToPath(
      new URL(
        "../../../../packages/content/dist/generated/5th.json",
        import.meta.url
      )
    ),
    resolve(process.cwd(), "../../packages/content/dist/generated/5th.json"),
    resolve(process.cwd(), "packages/content/dist/generated/5th.json"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    "Could not locate packages/content/dist/generated/5th.json. Build @realm/content before @realm/codex."
  );
}

/**
 * Converts a canonical rule slug into its Codex site URL with trailing slash.
 *
 * @param {string} slug - Canonical lowercase colon-separated slug
 * @returns {string} Root-relative Codex path
 */
function slugToPath(slug) {
  const parts = slug.split(":");
  const game = parts[0] ?? "v5";
  const entity = parts[1] ?? "rules";
  const rest = parts.slice(2);
  const gamePrefix =
    GAME_ROUTE_PREFIX[/** @type {keyof typeof GAME_ROUTE_PREFIX} */ (game)] ??
    `5th/${game}`;
  const entitySegment =
    ENTITY_ROUTE_SEGMENT[
      /** @type {keyof typeof ENTITY_ROUTE_SEGMENT} */ (entity)
    ] ?? `${entity}s`;
  return `/${gamePrefix}/${entitySegment}/${rest.join("/")}/`;
}

/**
 * Loads compiled 5th Edition rule definitions from disk.
 *
 * @returns {RuleDefinition[]} Array of validated rule definition objects
 */
function loadFifthDefinitions() {
  /** @type {unknown} */
  const raw = JSON.parse(readFileSync(resolveFifthShardPath(), "utf8"));
  if (!Array.isArray(raw)) {
    throw new Error("Expected 5th.json to contain a JSON array of entries.");
  }
  return /** @type {CompiledRuleEntry[]} */ (raw).map(
    (entry) => entry.definition
  );
}

/**
 * Sorts rule definitions alphabetically by display name.
 *
 * @param {RuleDefinition[]} defs - Definitions to copy and sort
 * @returns {RuleDefinition[]} Newly sorted array
 */
function sortByName(defs) {
  return [...defs].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Maps rule definitions to Starlight sidebar link objects sorted by name.
 *
 * @param {RuleDefinition[]} defs - Rule definitions to link
 * @returns {SidebarLink[]} Sidebar link entries
 */
function toLinks(defs) {
  return sortByName(defs).map((def) => ({
    label: def.name,
    link: slugToPath(def.slug),
  }));
}

/**
 * Builds non-coterie Merit or Flaw sidebar items with Background-linked entries
 * placed in a collapsed subsection at the bottom.
 *
 * @param {RuleDefinition[]} defs - All `v5:merit` or `v5:flaw` definitions
 * @param {Set<string>} backgroundKeys - Final slug segments of all `v5:background` entries
 * @param {SidebarLink} overviewLink - Index link shown at the top of the group
 * @param {string} backgroundSubgroupLabel - Label for the trailing Background subgroup
 * @returns {SidebarItem[]} Ordered sidebar items
 */
function buildNonCoterieTraitItems(
  defs,
  backgroundKeys,
  overviewLink,
  backgroundSubgroupLabel
) {
  const nonCoterie = defs.filter(
    (def) => !COTERIE_GROUPS.has(def.mechanics?.group ?? "")
  );
  const standard = nonCoterie.filter(
    (def) => !backgroundKeys.has(def.mechanics?.group ?? "")
  );
  const backgroundLinked = nonCoterie.filter((def) =>
    backgroundKeys.has(def.mechanics?.group ?? "")
  );

  /** @type {SidebarItem[]} */
  const items = [overviewLink, ...toLinks(standard)];
  if (backgroundLinked.length > 0) {
    items.push({
      label: backgroundSubgroupLabel,
      collapsed: true,
      items: toLinks(backgroundLinked),
    });
  }
  return items;
}

/**
 * Resolves an ordered list of rule slugs into Starlight link items.
 *
 * @param {Map<string, RuleDefinition>} bySlug - Lookup table of compiled definitions
 * @param {string[]} slugs - Ordered canonical rule slugs
 * @returns {SidebarLink[]} Links for every slug present in the shard
 */
function resolveSlugLinks(bySlug, slugs) {
  /** @type {SidebarLink[]} */
  const links = [];
  for (const slug of slugs) {
    const def = bySlug.get(slug);
    if (def) {
      links.push({ label: def.name, link: slugToPath(def.slug) });
    }
  }
  return links;
}

/**
 * Builds the complete Starlight sidebar configuration for Realm of Darkness Codex.
 *
 * Every large dropdown defaults to `collapsed: true` so navigation stays scannable
 * across 700+ compiled 5th Edition entries.
 *
 * @returns {SidebarItem[]} Top-level Starlight sidebar array
 */
export function buildCodexSidebar() {
  const definitions = loadFifthDefinitions();
  const bySlug = new Map(definitions.map((def) => [def.slug, def]));

  const byPrefixAndKind = (
    /** @type {string} */ prefix,
    /** @type {string} */ kind
  ) =>
    definitions.filter(
      (def) => def.slug.startsWith(prefix) && def.kind === kind
    );

  const attributes = byPrefixAndKind("5th:", "5th:attribute");
  const skills = byPrefixAndKind("5th:", "5th:skill");
  const clans = byPrefixAndKind("v5:", "v5:clan");
  const predatorTypes = byPrefixAndKind("v5:", "v5:predator-type");
  const disciplines = byPrefixAndKind("v5:", "v5:discipline");
  const backgrounds = byPrefixAndKind("v5:", "v5:background");
  const loresheets = byPrefixAndKind("v5:", "v5:loresheet");
  const merits = byPrefixAndKind("v5:", "v5:merit");
  const flaws = byPrefixAndKind("v5:", "v5:flaw");

  // Derive background keys dynamically from compiled `v5:background:*` entries.
  const backgroundKeys = new Set(
    backgrounds.map((def) => def.slug.split(":")[2] ?? "").filter(Boolean)
  );

  const coterieMerits = merits.filter(
    (def) => def.mechanics?.group === "coterie"
  );
  const clanCoterieMerits = merits.filter(
    (def) => def.mechanics?.group === "clan-coterie"
  );
  const coterieFlaws = flaws.filter((def) =>
    COTERIE_GROUPS.has(def.mechanics?.group ?? "")
  );

  /** @type {SidebarLink[]} */
  const beastAndHumanityLinks = [];
  for (const item of BEAST_AND_HUMANITY_ITEMS) {
    if ("link" in item && item.link && item.label) {
      beastAndHumanityLinks.push({ label: item.label, link: item.link });
    } else if ("slug" in item && item.slug) {
      const def = bySlug.get(item.slug);
      if (def) {
        beastAndHumanityLinks.push({
          label: def.name,
          link: slugToPath(def.slug),
        });
      }
    }
  }

  return [
    {
      label: "Codex",
      items: [{ label: "Home", link: "/" }],
    },
    {
      label: "5th Edition — Vampire (V5)",
      items: [
        { label: "Overview", link: "/5th/v5/" },
        { label: "World", link: "/5th/v5/world/" },
        {
          label: "Characters",
          items: [
            {
              label: "Character Creation",
              link: "/5th/v5/rules/character-creation/",
            },
            {
              label: "Clans",
              collapsed: true,
              items: [
                { label: "All Clans", link: "/5th/v5/clans/" },
                ...toLinks(clans),
              ],
            },
            {
              label: "Attributes",
              collapsed: true,
              items: [
                { label: "All Attributes", link: "/5th/v5/attributes/" },
                ...toLinks(attributes),
              ],
            },
            {
              label: "Skills",
              collapsed: true,
              items: [
                { label: "All Skills", link: "/5th/v5/skills/" },
                ...toLinks(skills),
              ],
            },
            {
              label: "Predator Types",
              collapsed: true,
              items: [
                {
                  label: "All Predator Types",
                  link: "/5th/v5/predator-types/",
                },
                ...toLinks(predatorTypes),
              ],
            },
            {
              label: "Disciplines",
              collapsed: true,
              items: [
                {
                  label: "All Disciplines & Blood Magic",
                  link: "/5th/v5/disciplines/",
                },
                ...toLinks(disciplines),
              ],
            },
            {
              label: "Advantages & Flaws",
              collapsed: true,
              items: [
                { label: "Overview", link: "/5th/v5/advantages-and-flaws/" },
                {
                  label: "Merits",
                  collapsed: true,
                  items: buildNonCoterieTraitItems(
                    merits,
                    backgroundKeys,
                    { label: "All Merits", link: "/5th/v5/merits/" },
                    "Background Merits"
                  ),
                },
                {
                  label: "Flaws",
                  collapsed: true,
                  items: buildNonCoterieTraitItems(
                    flaws,
                    backgroundKeys,
                    { label: "All Flaws", link: "/5th/v5/flaws/" },
                    "Background Flaws"
                  ),
                },
                {
                  label: "Backgrounds",
                  collapsed: true,
                  items: [
                    { label: "All Backgrounds", link: "/5th/v5/backgrounds/" },
                    ...toLinks(backgrounds),
                  ],
                },
                {
                  label: "Loresheets",
                  collapsed: true,
                  items: [
                    { label: "All Loresheets", link: "/5th/v5/loresheets/" },
                    ...toLinks(loresheets),
                  ],
                },
              ],
            },
          ],
        },
        {
          label: "Coterie",
          collapsed: true,
          items: [
            { label: "Overview & Domain", link: "/5th/v5/coterie/" },
            {
              label: "Coterie Merits",
              collapsed: true,
              items: toLinks(coterieMerits),
            },
            {
              label: "Clan Coterie Merits",
              collapsed: true,
              items: toLinks(clanCoterieMerits),
            },
            {
              label: "Coterie Flaws",
              collapsed: true,
              items: toLinks(coterieFlaws),
            },
          ],
        },
        {
          label: "Rules",
          collapsed: true,
          items: [
            { label: "All Rules", link: "/5th/v5/rules/" },
            {
              label: "Core Dice & Tests",
              collapsed: true,
              items: resolveSlugLinks(bySlug, CORE_DICE_SLUGS),
            },
            {
              label: "The Blood & Hunger",
              collapsed: true,
              items: resolveSlugLinks(bySlug, BLOOD_AND_HUNGER_SLUGS),
            },
            {
              label: "Beast, Humanity & Progression",
              collapsed: true,
              items: beastAndHumanityLinks,
            },
            { label: "Effects", link: "/5th/v5/effects/" },
          ],
        },
      ],
    },
  ];
}
