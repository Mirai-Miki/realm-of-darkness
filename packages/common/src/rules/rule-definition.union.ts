/**
 * Discriminated union of all strict structured rule definition schemas.
 *
 * Every variant composes `baseRuleDefinitionFields` with `z.strictObject` and
 * a kind-specific strict `mechanics` schema so static rule files and custom
 * database records share a single source of truth.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import {
  Wod5AttributeMechanicsDataSchema,
  Wod5SkillMechanicsDataSchema,
} from "../character/5th-edition/wod5-core-traits.definitions";
import {
  V5AdvantageCategory,
  V5AdvantageMechanicsDataSchema,
  V5BaneMechanicsDataSchema,
  V5CeremonyMechanicsDataSchema,
  V5ClanMechanicsDataSchema,
  V5CompulsionMechanicsDataSchema,
  V5DisciplineMechanicsDataSchema,
  V5FormulaMechanicsDataSchema,
  V5LoresheetMechanicsDataSchema,
  V5LoresheetTierMechanicsDataSchema,
  V5PowerMechanicsDataSchema,
  V5PredatorTypeMechanicsDataSchema,
  V5RitualMechanicsDataSchema,
} from "../character/5th-edition/v5";
import { DicePoolSpecDataSchema } from "../dice";
import {
  baseRuleDefinitionFields,
  RuleKind,
  RuleSlugSchema,
} from "./rule-primitives.definitions";

/**
 * Strict mechanics payload for general system rule entries.
 */
export const SystemRuleMechanicsDataSchema = z.strictObject({
  topic: z.string().min(1).max(80).optional(),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  relatedRules: z.array(RuleSlugSchema).default([]),
});

/**
 * Inferred TypeScript type for system rule mechanics data.
 */
export type SystemRuleMechanicsData = z.infer<
  typeof SystemRuleMechanicsDataSchema
>;

/**
 * Strict mechanics payload for standalone rule effect entries.
 */
export const EffectRuleMechanicsDataSchema = z.strictObject({
  topic: z.string().min(1).max(80).optional(),
  relatedRules: z.array(RuleSlugSchema).default([]),
});

/**
 * Inferred TypeScript type for standalone effect rule mechanics data.
 */
export type EffectRuleMechanicsData = z.infer<
  typeof EffectRuleMechanicsDataSchema
>;

/**
 * Strict rule definition schema for an edition-shared 5th Edition Attribute entry.
 */
export const Wod5AttributeRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.Wod5Attribute),
  mechanics: Wod5AttributeMechanicsDataSchema,
});

/**
 * Strict rule definition schema for an edition-shared 5th Edition Skill entry.
 */
export const Wod5SkillRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.Wod5Skill),
  mechanics: Wod5SkillMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 clan, Caitiff, or Thin-Blood entry.
 */
export const V5ClanRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Clan),
  mechanics: V5ClanMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 clan bane entry.
 */
export const V5BaneRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Bane),
  mechanics: V5BaneMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 universal or clan compulsion entry.
 */
export const V5CompulsionRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Compulsion),
  mechanics: V5CompulsionMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 discipline parent entry.
 */
export const V5DisciplineRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Discipline),
  mechanics: V5DisciplineMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 discipline power entry.
 */
export const V5PowerRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Power),
  mechanics: V5PowerMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 Blood Sorcery ritual entry.
 */
export const V5RitualRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Ritual),
  mechanics: V5RitualMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 Oblivion ceremony entry.
 */
export const V5CeremonyRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Ceremony),
  mechanics: V5CeremonyMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 Thin-Blood Alchemy formula entry.
 */
export const V5FormulaRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Formula),
  mechanics: V5FormulaMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 predator type entry.
 */
export const V5PredatorTypeRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5PredatorType),
  mechanics: V5PredatorTypeMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a V5 merit entry.
 * Narrowing `category` ensures merit rules cannot be mislabeled as flaws or backgrounds.
 */
export const V5MeritRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Merit),
  mechanics: V5AdvantageMechanicsDataSchema.extend({
    category: z.literal(V5AdvantageCategory.Merit),
  }),
});

/**
 * Strict rule definition schema for a V5 flaw entry.
 * Narrowing `category` ensures flaw rules cannot be mislabeled as merits or backgrounds.
 */
export const V5FlawRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Flaw),
  mechanics: V5AdvantageMechanicsDataSchema.extend({
    category: z.literal(V5AdvantageCategory.Flaw),
  }),
});

/**
 * Strict rule definition schema for a V5 background entry.
 * Narrowing `category` ensures background rules cannot be mislabeled as merits or flaws.
 */
export const V5BackgroundRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Background),
  mechanics: V5AdvantageMechanicsDataSchema.extend({
    category: z.literal(V5AdvantageCategory.Background),
  }),
});

/**
 * Strict rule definition schema for a V5 loresheet parent entry.
 */
export const V5LoresheetRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5Loresheet),
  mechanics: V5LoresheetMechanicsDataSchema,
});

/**
 * Strict rule definition schema for an atomic V5 loresheet tier entry.
 */
export const V5LoresheetTierRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.V5LoresheetTier),
  mechanics: V5LoresheetTierMechanicsDataSchema,
});

/**
 * Strict rule definition schema for a core system rule entry.
 */
export const SystemRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.RuleSystem),
  mechanics: SystemRuleMechanicsDataSchema.default({
    dicePools: [],
    relatedRules: [],
  }),
});

/**
 * Strict rule definition schema for a standalone effect rule entry.
 */
export const EffectRuleDefinitionDataSchema = z.strictObject({
  ...baseRuleDefinitionFields,
  kind: z.literal(RuleKind.RuleEffect),
  mechanics: EffectRuleMechanicsDataSchema.default({
    relatedRules: [],
  }),
});

/**
 * Canonical discriminated union of all strict rule definition contracts.
 *
 * Every variant rejects unrecognized keys via `z.strictObject` so schema drift
 * and typos fail validation immediately across all consumers.
 */
export const RuleDefinitionDataSchema = z.discriminatedUnion("kind", [
  Wod5AttributeRuleDefinitionDataSchema,
  Wod5SkillRuleDefinitionDataSchema,
  V5ClanRuleDefinitionDataSchema,
  V5BaneRuleDefinitionDataSchema,
  V5CompulsionRuleDefinitionDataSchema,
  V5DisciplineRuleDefinitionDataSchema,
  V5PowerRuleDefinitionDataSchema,
  V5RitualRuleDefinitionDataSchema,
  V5CeremonyRuleDefinitionDataSchema,
  V5FormulaRuleDefinitionDataSchema,
  V5PredatorTypeRuleDefinitionDataSchema,
  V5MeritRuleDefinitionDataSchema,
  V5FlawRuleDefinitionDataSchema,
  V5BackgroundRuleDefinitionDataSchema,
  V5LoresheetRuleDefinitionDataSchema,
  V5LoresheetTierRuleDefinitionDataSchema,
  SystemRuleDefinitionDataSchema,
  EffectRuleDefinitionDataSchema,
]);

/**
 * Inferred TypeScript type for any validated rule definition DTO.
 */
export type RuleDefinitionData = z.infer<typeof RuleDefinitionDataSchema>;
