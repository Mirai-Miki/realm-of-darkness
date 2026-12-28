/**
 * Vampire: The Masquerade 5th Edition — Discipline & Power Schemas.
 *
 * Defines strict mechanics schemas for disciplines, powers, Blood Sorcery
 * rituals, Oblivion ceremonies, and Thin-Blood Alchemy formulae.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { DicePoolSpecDataSchema, V5ResonanceTypeSchema } from "../../../dice";
// Import directly from rule-primitives to avoid a circular dependency with
// rules/rule-definition.union.ts, which consumes these V5 mechanics schemas.
import {
  RuleDurationDataSchema,
  RuleSlugSchema,
} from "../../../rules/rule-primitives.definitions";
import { V5CostDataSchema } from "./v5-cost.definitions";

/**
 * Broad thematic classification for a V5 discipline.
 */
export const V5DisciplineCategory = {
  Physical: "physical",
  Mental: "mental",
  Social: "social",
  Sorcery: "sorcery",
  Alchemy: "alchemy",
} as const;

/**
 * Zod schema validating V5 discipline categories.
 */
export const V5DisciplineCategorySchema = z.enum(V5DisciplineCategory);

/**
 * Inferred TypeScript type for V5 discipline categories.
 */
export type V5DisciplineCategory = z.infer<typeof V5DisciplineCategorySchema>;

/**
 * Qualitative Masquerade breach risk associated with using a discipline.
 */
export const V5MasqueradeThreat = {
  Low: "low",
  Medium: "medium",
  High: "high",
} as const;

/**
 * Zod schema validating V5 Masquerade threat levels.
 */
export const V5MasqueradeThreatSchema = z.enum(V5MasqueradeThreat);

/**
 * Inferred TypeScript type for V5 Masquerade threat levels.
 */
export type V5MasqueradeThreat = z.infer<typeof V5MasqueradeThreatSchema>;

/**
 * Strict mechanics payload for a V5 discipline parent definition.
 *
 * Reuses `V5ResonanceTypeSchema` from the dice module so blood resonance types
 * stay defined in one shared location.
 */
export const V5DisciplineMechanicsDataSchema = z.strictObject({
  category: V5DisciplineCategorySchema,
  resonance: z.array(V5ResonanceTypeSchema).default([]),
  masqueradeThreat: V5MasqueradeThreatSchema,
  clans: z.array(RuleSlugSchema).default([]),
});

/**
 * Inferred TypeScript type for V5 discipline mechanics data.
 */
export type V5DisciplineMechanicsData = z.infer<
  typeof V5DisciplineMechanicsDataSchema
>;

/**
 * Amalgam secondary discipline requirement attached to a V5 discipline power.
 */
export const V5PowerAmalgamDataSchema = z.strictObject({
  discipline: RuleSlugSchema,
  level: z.int().min(1).max(5),
});

/**
 * Inferred TypeScript type for a V5 power amalgam requirement.
 */
export type V5PowerAmalgamData = z.infer<typeof V5PowerAmalgamDataSchema>;

/**
 * Strict mechanics payload for a V5 discipline power (Levels 1–5).
 */
export const V5PowerMechanicsDataSchema = z.strictObject({
  discipline: RuleSlugSchema,
  level: z.int().min(1).max(5),
  passive: z.boolean().default(false),
  amalgam: V5PowerAmalgamDataSchema.optional(),
  prerequisites: z.array(RuleSlugSchema).default([]),
  cost: V5CostDataSchema,
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  duration: RuleDurationDataSchema,
});

/**
 * Inferred TypeScript type for V5 discipline power mechanics data.
 */
export type V5PowerMechanicsData = z.infer<typeof V5PowerMechanicsDataSchema>;

/**
 * Strict mechanics payload for a V5 Blood Sorcery ritual (Levels 1–5).
 */
export const V5RitualMechanicsDataSchema = z.strictObject({
  discipline: RuleSlugSchema,
  level: z.int().min(1).max(5),
  cost: V5CostDataSchema,
  ingredients: z.array(z.string().min(1)).default([]),
  process: z.string().min(1).max(500).optional(),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  duration: RuleDurationDataSchema,
});

/**
 * Inferred TypeScript type for V5 Blood Sorcery ritual mechanics data.
 */
export type V5RitualMechanicsData = z.infer<typeof V5RitualMechanicsDataSchema>;

/**
 * Strict mechanics payload for a V5 Oblivion ceremony (Levels 1–5).
 */
export const V5CeremonyMechanicsDataSchema = z.strictObject({
  discipline: RuleSlugSchema,
  level: z.int().min(1).max(5),
  prerequisitePower: RuleSlugSchema,
  cost: V5CostDataSchema,
  ingredients: z.array(z.string().min(1)).default([]),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  duration: RuleDurationDataSchema,
});

/**
 * Inferred TypeScript type for V5 Oblivion ceremony mechanics data.
 */
export type V5CeremonyMechanicsData = z.infer<
  typeof V5CeremonyMechanicsDataSchema
>;

/**
 * Strict mechanics payload for a V5 Thin-Blood Alchemy formula (Levels 1–5).
 */
export const V5FormulaMechanicsDataSchema = z.strictObject({
  discipline: RuleSlugSchema,
  level: z.int().min(1).max(5),
  counterfeitPower: RuleSlugSchema.optional(),
  cost: V5CostDataSchema,
  ingredients: z.array(z.string().min(1)).default([]),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
  duration: RuleDurationDataSchema,
});

/**
 * Inferred TypeScript type for V5 Thin-Blood Alchemy formula mechanics data.
 */
export type V5FormulaMechanicsData = z.infer<
  typeof V5FormulaMechanicsDataSchema
>;
