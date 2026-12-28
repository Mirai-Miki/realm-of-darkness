/**
 * Vampire: The Masquerade 5th Edition — Activation Cost Schemas.
 *
 * Defines the strict discriminated union representing power, ritual, ceremony,
 * alchemy formula, and loresheet tier activation costs in V5.
 *
 * @packageDocumentation
 */

import { z } from "zod";

/**
 * Supported V5 activation cost categories.
 */
export const V5CostKind = {
  Free: "free",
  Rouse: "rouse",
  Variable: "variable",
  Special: "special",
} as const;

/**
 * Zod schema for validating V5 activation cost categories.
 */
export const V5CostKindSchema = z.enum(V5CostKind);

/**
 * Inferred TypeScript type for V5 activation cost categories.
 */
export type V5CostKind = z.infer<typeof V5CostKindSchema>;

/**
 * Free activation cost (no Rouse Check or Willpower expenditure required).
 */
export const V5FreeCostDataSchema = z.strictObject({
  kind: z.literal(V5CostKind.Free),
  note: z.string().max(300).optional(),
});

/**
 * Fixed Rouse Check activation cost, with optional Oblivion Stain risk and Willpower cost.
 */
export const V5RouseCostDataSchema = z.strictObject({
  kind: z.literal(V5CostKind.Rouse),
  rouseChecks: z.int().min(1).max(10),
  stainOnRouseFailure: z.boolean().optional(),
  willpower: z.int().min(1).max(10).optional(),
  note: z.string().max(300).optional(),
});

/**
 * Variable activation cost where the exact expenditure depends on context or scaling.
 */
export const V5VariableCostDataSchema = z.strictObject({
  kind: z.literal(V5CostKind.Variable),
  rouseChecks: z.int().min(1).max(10).optional(),
  stainOnRouseFailure: z.boolean().optional(),
  willpower: z.int().min(1).max(10).optional(),
  note: z.string().max(300).optional(),
});

/**
 * Special activation cost governed by custom narrative or mechanical conditions.
 */
export const V5SpecialCostDataSchema = z.strictObject({
  kind: z.literal(V5CostKind.Special),
  rouseChecks: z.int().min(1).max(10).optional(),
  stainOnRouseFailure: z.boolean().optional(),
  willpower: z.int().min(1).max(10).optional(),
  note: z.string().max(300).optional(),
});

/**
 * Strict discriminated union representing any V5 rule activation cost.
 *
 * Every branch uses `z.strictObject` so invalid fields (such as passing
 * `rouseChecks` on a `"free"` cost or using a typoed key) fail validation.
 */
export const V5CostDataSchema = z.discriminatedUnion("kind", [
  V5FreeCostDataSchema,
  V5RouseCostDataSchema,
  V5VariableCostDataSchema,
  V5SpecialCostDataSchema,
]);

/**
 * Inferred TypeScript type for a V5 rule activation cost DTO.
 */
export type V5CostData = z.infer<typeof V5CostDataSchema>;
