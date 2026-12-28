/**
 * Vampire: The Masquerade 5th Edition — Character Options Schemas.
 *
 * Defines strict mechanics schemas for predator types, advantages (merits,
 * flaws, and backgrounds), loresheets, and atomic loresheet tiers.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { DicePoolSpecDataSchema } from "../../../dice";
// Import directly from rule-primitives to avoid a circular dependency with
// rules/rule-definition.union.ts, which consumes these V5 mechanics schemas.
import {
  RuleDurationDataSchema,
  RuleSlugSchema,
} from "../../../rules/rule-primitives.definitions";
import { V5CostDataSchema } from "./v5-cost.definitions";

/**
 * Structured reference to an advantage or flaw granted by a V5 predator type.
 */
export const V5PredatorTypeGrantDataSchema = z.strictObject({
  slug: RuleSlugSchema,
  dots: z.int().min(1).max(5).optional(),
  note: z.string().max(200).optional(),
});

/**
 * Inferred TypeScript type for a V5 predator type advantage/flaw grant.
 */
export type V5PredatorTypeGrantData = z.infer<
  typeof V5PredatorTypeGrantDataSchema
>;

/**
 * Strict mechanics payload for a V5 predator type definition.
 */
export const V5PredatorTypeMechanicsDataSchema = z.strictObject({
  huntingPool: DicePoolSpecDataSchema,
  disciplineChoices: z.array(RuleSlugSchema).min(1),
  specialtyChoices: z.array(z.string().min(1)).default([]),
  humanityDelta: z.int().min(-3).max(3).default(0),
  bloodPotencyDelta: z.int().min(0).max(2).default(0),
  grantsAdvantages: z.array(V5PredatorTypeGrantDataSchema).default([]),
  grantsFlaws: z.array(V5PredatorTypeGrantDataSchema).default([]),
});

/**
 * Inferred TypeScript type for V5 predator type mechanics data.
 */
export type V5PredatorTypeMechanicsData = z.infer<
  typeof V5PredatorTypeMechanicsDataSchema
>;

/**
 * Classification of V5 character advantages and flaws.
 */
export const V5AdvantageCategory = {
  Merit: "merit",
  Flaw: "flaw",
  Background: "background",
} as const;

/**
 * Zod schema validating V5 advantage categories.
 */
export const V5AdvantageCategorySchema = z.enum(V5AdvantageCategory);

/**
 * Inferred TypeScript type for V5 advantage categories.
 */
export type V5AdvantageCategory = z.infer<typeof V5AdvantageCategorySchema>;

/**
 * Strict mechanics payload shared by V5 merits, flaws, and backgrounds.
 */
export const V5AdvantageMechanicsDataSchema = z.strictObject({
  category: V5AdvantageCategorySchema,
  group: z.string().min(1).max(80).optional(),
  dots: z.array(z.int().min(1).max(5)).min(1),
  thinBloodOnly: z.boolean().default(false),
  repeatable: z.boolean().default(false),
  mutuallyExclusiveWith: z.array(RuleSlugSchema).default([]),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
});

/**
 * Inferred TypeScript type for V5 advantage mechanics data.
 */
export type V5AdvantageMechanicsData = z.infer<
  typeof V5AdvantageMechanicsDataSchema
>;

/**
 * Strict mechanics payload for a V5 loresheet parent definition.
 *
 * Every loresheet references exactly five atomic tier entries (dots 1–5).
 */
export const V5LoresheetMechanicsDataSchema = z.strictObject({
  clans: z.array(RuleSlugSchema).default([]),
  tiers: z.array(RuleSlugSchema).length(5),
});

/**
 * Inferred TypeScript type for V5 loresheet mechanics data.
 */
export type V5LoresheetMechanicsData = z.infer<
  typeof V5LoresheetMechanicsDataSchema
>;

/**
 * Strict mechanics payload for an atomic V5 loresheet tier entry (1–5 dots).
 */
export const V5LoresheetTierMechanicsDataSchema = z.strictObject({
  loresheet: RuleSlugSchema,
  level: z.int().min(1).max(5),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  cost: V5CostDataSchema.optional(),
  duration: RuleDurationDataSchema.optional(),
});

/**
 * Inferred TypeScript type for V5 loresheet tier mechanics data.
 */
export type V5LoresheetTierMechanicsData = z.infer<
  typeof V5LoresheetTierMechanicsDataSchema
>;
