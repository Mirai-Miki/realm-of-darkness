/**
 * Cross-reference extraction, global uniqueness validation, edition isolation,
 * and DFS dependency cycle detection for `@realm/content` rule graphs.
 *
 * Bidirectional parent↔child links (`clan ↔ primaryBane`, `clan ↔ discipline`,
 * `loresheet ↔ loresheet-tier`), symmetric links (`mutuallyExclusiveWith`), and
 * body `<RuleLink>` references are normal domain relationships — DFS cycle
 * detection runs exclusively on directed dependency edges (`prerequisites`,
 * `amalgam.discipline`, `prerequisitePower`, `counterfeitPower`).
 *
 * @packageDocumentation
 */

import { RealmError, RuleKind } from "@realm/common";
import type { RuleDefinitionData, RuleSlug } from "@realm/common";

/** Validated rule entry parsed directly from an atomic `.mdx` rule file. */
export interface ParsedRuleFile {
  /** Absolute path to the source `.mdx` file (or synthetic source name in tests). */
  filePath: string;
  /** Validated strict rule definition DTO from YAML frontmatter. */
  definition: RuleDefinitionData;
  /** Stripped MDX body (with `{frontmatter.*}` and pure tags intact). */
  rawBody: string;
  /** Canonical slugs referenced via `<RuleLink slug="..." />` inside the body. */
  ruleLinks: RuleSlug[];
}

/** Expected cross-reference extracted from a rule's mechanics or body. */
interface CrossRefExpectation {
  field: string;
  targetSlug: RuleSlug;
  expectedKinds: readonly RuleKind[] | null;
  isDependencyEdge: boolean;
}

/**
 * Extracts all structured cross-references from a rule definition, marking
 * directed prerequisite/dependency edges for cycle detection.
 */
function extractCrossReferences(entry: ParsedRuleFile): CrossRefExpectation[] {
  const { definition, ruleLinks } = entry;
  const refs: CrossRefExpectation[] = [];
  const push = (
    field: string,
    targetSlug: RuleSlug,
    expectedKinds: readonly RuleKind[] | null,
    isDependencyEdge = false
  ): void => {
    refs.push({ field, targetSlug, expectedKinds, isDependencyEdge });
  };

  switch (definition.kind) {
    case RuleKind.V5Clan:
      definition.mechanics.disciplines.forEach((s) =>
        push("mechanics.disciplines", s, [RuleKind.V5Discipline])
      );
      if (definition.mechanics.primaryBane) {
        push("mechanics.primaryBane", definition.mechanics.primaryBane, [
          RuleKind.V5Bane,
        ]);
      }
      definition.mechanics.variantBanes.forEach((s) =>
        push("mechanics.variantBanes", s, [RuleKind.V5Bane])
      );
      if (definition.mechanics.compulsion) {
        push("mechanics.compulsion", definition.mechanics.compulsion, [
          RuleKind.V5Compulsion,
        ]);
      }
      break;
    case RuleKind.V5Bane:
      push("mechanics.clan", definition.mechanics.clan, [RuleKind.V5Clan]);
      break;
    case RuleKind.V5Compulsion:
      if (definition.mechanics.clan) {
        push("mechanics.clan", definition.mechanics.clan, [RuleKind.V5Clan]);
      }
      break;
    case RuleKind.V5Discipline:
      definition.mechanics.clans.forEach((s) =>
        push("mechanics.clans", s, [RuleKind.V5Clan])
      );
      break;
    case RuleKind.V5Power:
      push("mechanics.discipline", definition.mechanics.discipline, [
        RuleKind.V5Discipline,
      ]);
      if (definition.mechanics.amalgam) {
        push(
          "mechanics.amalgam.discipline",
          definition.mechanics.amalgam.discipline,
          [RuleKind.V5Discipline],
          true
        );
      }
      definition.mechanics.prerequisites.forEach((s) =>
        push("mechanics.prerequisites", s, [RuleKind.V5Power], true)
      );
      break;
    case RuleKind.V5Ritual:
      push("mechanics.discipline", definition.mechanics.discipline, [
        RuleKind.V5Discipline,
      ]);
      break;
    case RuleKind.V5Ceremony:
      push("mechanics.discipline", definition.mechanics.discipline, [
        RuleKind.V5Discipline,
      ]);
      push(
        "mechanics.prerequisitePower",
        definition.mechanics.prerequisitePower,
        [RuleKind.V5Power],
        true
      );
      break;
    case RuleKind.V5Formula:
      push("mechanics.discipline", definition.mechanics.discipline, [
        RuleKind.V5Discipline,
      ]);
      if (definition.mechanics.counterfeitPower) {
        push(
          "mechanics.counterfeitPower",
          definition.mechanics.counterfeitPower,
          [RuleKind.V5Power],
          true
        );
      }
      break;
    case RuleKind.V5PredatorType:
      definition.mechanics.disciplineChoices.forEach((s) =>
        push("mechanics.disciplineChoices", s, [RuleKind.V5Discipline])
      );
      definition.mechanics.grantsAdvantages.forEach((g) =>
        push("mechanics.grantsAdvantages", g.slug, [
          RuleKind.V5Merit,
          RuleKind.V5Flaw,
          RuleKind.V5Background,
        ])
      );
      definition.mechanics.grantsFlaws.forEach((g) =>
        push("mechanics.grantsFlaws", g.slug, [RuleKind.V5Flaw])
      );
      break;
    case RuleKind.V5Merit:
    case RuleKind.V5Flaw:
    case RuleKind.V5Background:
      definition.mechanics.mutuallyExclusiveWith.forEach((s) =>
        push("mechanics.mutuallyExclusiveWith", s, [
          RuleKind.V5Merit,
          RuleKind.V5Flaw,
          RuleKind.V5Background,
        ])
      );
      break;
    case RuleKind.V5Loresheet:
      definition.mechanics.clans.forEach((s) =>
        push("mechanics.clans", s, [RuleKind.V5Clan])
      );
      definition.mechanics.tiers.forEach((s) =>
        push("mechanics.tiers", s, [RuleKind.V5LoresheetTier])
      );
      break;
    case RuleKind.V5LoresheetTier:
      push("mechanics.loresheet", definition.mechanics.loresheet, [
        RuleKind.V5Loresheet,
      ]);
      break;
    case RuleKind.RuleSystem:
    case RuleKind.RuleEffect:
      definition.mechanics.relatedRules.forEach((s) =>
        push("mechanics.relatedRules", s, null)
      );
      break;
    case RuleKind.Wod5Attribute:
    case RuleKind.Wod5Skill:
      // Edition-shared core traits have no structured slug references in mechanics;
      // body `<RuleLink>` tags are collected below.
      break;
  }

  ruleLinks.forEach((s) => push("body.<RuleLink>", s, null));
  return refs;
}

/**
 * Gate 4: Validates global uniqueness (rule slugs and embedded `effects[].slug`),
 * cross-reference integrity (existence, expected `kind`, matching `edition`),
 * and DFS cycle detection across directed dependency edges only.
 *
 * @param rules - Parsed rule entries to validate as a graph
 * @throws {RealmError} If any duplicate slug, broken ref, cross-edition ref, or cycle is found
 */
export function validateRuleGraph(rules: readonly ParsedRuleFile[]): void {
  const bySlug = new Map<RuleSlug, ParsedRuleFile>();
  const effectOwner = new Map<string, string>();

  for (const entry of rules) {
    const { slug } = entry.definition;
    const existing = bySlug.get(slug);
    if (existing) {
      throw new RealmError(`Duplicate rule slug '${slug}'`, {
        fields: {
          slug,
          firstFile: existing.filePath,
          duplicateFile: entry.filePath,
        },
      });
    }
    bySlug.set(slug, entry);

    for (const effect of entry.definition.effects) {
      const existingOwner = effectOwner.get(effect.slug);
      if (existingOwner) {
        throw new RealmError(
          `Duplicate embedded effect slug '${effect.slug}'`,
          {
            fields: {
              effectSlug: effect.slug,
              firstFile: existingOwner,
              duplicateFile: entry.filePath,
            },
          }
        );
      }
      effectOwner.set(effect.slug, entry.filePath);
    }
  }

  const depGraph = new Map<RuleSlug, RuleSlug[]>();
  for (const entry of rules) {
    const sourceSlug = entry.definition.slug;
    const sourceEdition = entry.definition.edition;
    const depTargets: RuleSlug[] = [];

    for (const ref of extractCrossReferences(entry)) {
      const target = bySlug.get(ref.targetSlug);
      if (!target) {
        throw new RealmError(
          `Broken rule reference '${sourceSlug}' (${ref.field}) -> '${ref.targetSlug}' does not exist`,
          {
            fields: {
              file: entry.filePath,
              sourceSlug,
              field: ref.field,
              targetSlug: ref.targetSlug,
            },
          }
        );
      }

      if (target.definition.edition !== sourceEdition) {
        throw new RealmError(
          `Cross-edition rule reference '${sourceSlug}' (${sourceEdition}) -> '${ref.targetSlug}' (${target.definition.edition})`,
          {
            fields: {
              file: entry.filePath,
              sourceSlug,
              sourceEdition,
              field: ref.field,
              targetSlug: ref.targetSlug,
              targetEdition: target.definition.edition,
            },
          }
        );
      }

      if (
        ref.expectedKinds !== null &&
        !ref.expectedKinds.includes(target.definition.kind)
      ) {
        throw new RealmError(
          `Invalid reference kind for '${sourceSlug}' (${ref.field}) -> '${ref.targetSlug}': expected ${ref.expectedKinds.join(" | ")}, got '${target.definition.kind}'`,
          {
            fields: {
              file: entry.filePath,
              sourceSlug,
              field: ref.field,
              targetSlug: ref.targetSlug,
              actualKind: target.definition.kind,
            },
          }
        );
      }

      if (ref.isDependencyEdge) {
        depTargets.push(ref.targetSlug);
      }
    }

    depGraph.set(sourceSlug, depTargets);
  }

  const visiting = new Set<RuleSlug>();
  const visited = new Set<RuleSlug>();
  const stack: RuleSlug[] = [];

  const dfs = (slug: RuleSlug): void => {
    if (visited.has(slug)) return;
    if (visiting.has(slug)) {
      const cycle = [...stack.slice(stack.indexOf(slug)), slug].join(" -> ");
      throw new RealmError(`Circular rule dependency detected: ${cycle}`, {
        fields: { cycle },
      });
    }

    visiting.add(slug);
    stack.push(slug);
    for (const next of depGraph.get(slug) ?? []) {
      dfs(next);
    }
    stack.pop();
    visiting.delete(slug);
    visited.add(slug);
  };

  for (const slug of depGraph.keys()) {
    dfs(slug);
  }
}

/**
 * Collects all deduplicated related rule slugs referenced by a rule's
 * structured mechanics or `<RuleLink>` body tags.
 *
 * @param entry - Parsed rule file entry
 * @returns Deduplicated array of referenced `RuleSlug` strings
 */
export function collectRelatedRuleSlugs(entry: ParsedRuleFile): RuleSlug[] {
  const unique = new Set<RuleSlug>();
  for (const ref of extractCrossReferences(entry)) {
    unique.add(ref.targetSlug);
  }
  unique.delete(entry.definition.slug);
  return Array.from(unique);
}
