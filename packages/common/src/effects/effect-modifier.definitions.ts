/**
 * Composable modifier primitive schemas for the Effect System.
 *
 * Covers sheet stat mutations, dice roll adjustments, tag/specialty grants,
 * and suppression rules targeting tags or modifier slugs.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import {
  ApplicationMode,
  ApplicationModeSchema,
  EvaluationPhaseSchema,
  RollModifierOp,
  RollModifierOpSchema,
  RollModifierTargetSchema,
  RollRuleFlagSchema,
  SheetModifierOp,
  SheetModifierOpSchema,
  TrackerOverflowPolicySchema,
} from "./effect-enums.definitions";
import { EffectPredicateSchema } from "./effect-predicate.definitions";

/**
 * Literal numeric value or sandboxed formula string referencing `@path` tokens.
 */
export const EffectValueExpressionSchema = z.union([
  z.number().finite(),
  z.string().min(1).max(200),
]);
export type EffectValueExpression = z.infer<typeof EffectValueExpressionSchema>;

/**
 * Sheet modifier altering any canonical stat/trait/tracker path or `sheet.<dot.path>`.
 */
export const SheetModifierDataSchema = z.object({
  kind: z.literal("sheet"),
  slug: z.string().min(1).max(80).optional(),
  label: z.string().max(100).optional(),
  target: z.string().min(1).max(120),
  op: SheetModifierOpSchema.default(SheetModifierOp.Add),
  value: EffectValueExpressionSchema,
  phase: EvaluationPhaseSchema.optional(),
  priority: z.int().min(-1000).max(1000).optional(),
  stackGroup: z.string().min(1).max(64).optional(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  overflowPolicy: TrackerOverflowPolicySchema.optional(),
  predicate: z.array(EffectPredicateSchema).default([]),
  tags: z.array(z.string().min(1).max(64)).default([]),
});
export type SheetModifierData = z.infer<typeof SheetModifierDataSchema>;

/**
 * Roll modifier altering dice pool, difficulty, auto-successes, secondary dice, or rule flags.
 */
export const RollModifierDataSchema = z.object({
  kind: z.literal("roll"),
  slug: z.string().min(1).max(80).optional(),
  label: z.string().max(100).optional(),
  selectors: z.array(z.string().min(1).max(80)).min(1),
  target: RollModifierTargetSchema.optional(),
  op: RollModifierOpSchema.default(RollModifierOp.Add),
  value: EffectValueExpressionSchema.optional(),
  flag: RollRuleFlagSchema.optional(),
  applicationMode: ApplicationModeSchema.default(ApplicationMode.Auto),
  stackGroup: z.string().min(1).max(64).optional(),
  priority: z.int().min(-1000).max(1000).default(20),
  predicate: z.array(EffectPredicateSchema).default([]),
  tags: z.array(z.string().min(1).max(64)).default([]),
});
export type RollModifierData = z.infer<typeof RollModifierDataSchema>;

/**
 * Grant modifier injecting predicate tags or temporary skill specialties.
 */
export const GrantModifierDataSchema = z.object({
  kind: z.literal("grant"),
  slug: z.string().min(1).max(80).optional(),
  grantType: z.enum(["tag", "specialty"]),
  target: z.string().min(1).max(120),
  value: z.string().min(1).max(100).optional(),
  predicate: z.array(EffectPredicateSchema).default([]),
});
export type GrantModifierData = z.infer<typeof GrantModifierDataSchema>;

/**
 * Suppress modifier disabling other modifiers by matching tag or slug.
 */
export const SuppressModifierDataSchema = z.object({
  kind: z.literal("suppress"),
  slug: z.string().min(1).max(80).optional(),
  targetTagOrSlug: z.string().min(1).max(80),
  predicate: z.array(EffectPredicateSchema).default([]),
});
export type SuppressModifierData = z.infer<typeof SuppressModifierDataSchema>;

/**
 * Discriminated union of all effect modifier primitives.
 */
export const EffectModifierDataSchema = z.discriminatedUnion("kind", [
  SheetModifierDataSchema,
  RollModifierDataSchema,
  GrantModifierDataSchema,
  SuppressModifierDataSchema,
]);
export type EffectModifierData = z.infer<typeof EffectModifierDataSchema>;
