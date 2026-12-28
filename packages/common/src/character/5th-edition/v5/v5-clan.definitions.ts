/**
 * Vampire: The Masquerade 5th Edition — Clan, Bane, and Compulsion Schemas.
 *
 * Defines strict mechanics schemas for clans (including Caitiff and
 * Thin-Bloods), primary and alternate banes, and universal/clan compulsions.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import {
  ClanCompulsionSchema,
  CompulsionSchema,
  DicePoolSpecDataSchema,
} from "../../../dice";
// Import directly from rule-primitives to avoid a circular dependency with
// rules/rule-definition.union.ts, which consumes these V5 mechanics schemas.
import { RuleSlugSchema } from "../../../rules/rule-primitives.definitions";

/**
 * Classification distinguishing standard clans from Caitiff and Thin-Bloods.
 * Allows Caitiff and Thin-Bloods to omit standard clan-only assumptions.
 */
export const V5ClanClassification = {
  Clan: "clan",
  Caitiff: "caitiff",
  ThinBlood: "thin_blood",
} as const;

/**
 * Zod schema validating V5 clan classifications.
 */
export const V5ClanClassificationSchema = z.enum(V5ClanClassification);

/**
 * Inferred TypeScript type for V5 clan classifications.
 */
export type V5ClanClassification = z.infer<typeof V5ClanClassificationSchema>;

/**
 * Strict mechanics payload for a V5 clan, Caitiff, or Thin-Blood entry.
 *
 * `disciplines` permits 0..3 entries and `primaryBane`/`compulsion` are optional
 * so Caitiff and Thin-Bloods validate without artificial placeholders.
 */
export const V5ClanMechanicsDataSchema = z.strictObject({
  classification: V5ClanClassificationSchema,
  nicknames: z.array(z.string().min(1)).default([]),
  disciplines: z.array(RuleSlugSchema).min(0).max(3),
  primaryBane: RuleSlugSchema.optional(),
  variantBanes: z.array(RuleSlugSchema).default([]),
  compulsion: RuleSlugSchema.optional(),
  xpMultiplierOverride: z.int().min(1).max(10).optional(),
});

/**
 * Inferred TypeScript type for V5 clan mechanics data.
 */
export type V5ClanMechanicsData = z.infer<typeof V5ClanMechanicsDataSchema>;

/**
 * Distinguishes a clan's default primary bane from optional alternate banes.
 */
export const V5BaneVariant = {
  Primary: "primary",
  Alternate: "alternate",
} as const;

/**
 * Zod schema validating V5 bane variants.
 */
export const V5BaneVariantSchema = z.enum(V5BaneVariant);

/**
 * Inferred TypeScript type for V5 bane variants.
 */
export type V5BaneVariant = z.infer<typeof V5BaneVariantSchema>;

/**
 * Strict mechanics payload for a V5 clan bane definition.
 */
export const V5BaneMechanicsDataSchema = z.strictObject({
  clan: RuleSlugSchema,
  variant: V5BaneVariantSchema,
  scalesWithBaneSeverity: z.boolean(),
  dicePools: z.array(DicePoolSpecDataSchema).default([]),
});

/**
 * Inferred TypeScript type for V5 bane mechanics data.
 */
export type V5BaneMechanicsData = z.infer<typeof V5BaneMechanicsDataSchema>;

/**
 * Scope distinguishing universal compulsions from clan-specific compulsions.
 */
export const V5CompulsionScope = {
  Universal: "universal",
  Clan: "clan",
} as const;

/**
 * Zod schema validating V5 compulsion scopes.
 */
export const V5CompulsionScopeSchema = z.enum(V5CompulsionScope);

/**
 * Inferred TypeScript type for V5 compulsion scopes.
 */
export type V5CompulsionScope = z.infer<typeof V5CompulsionScopeSchema>;

/**
 * Strict mechanics payload for a V5 universal or clan compulsion definition.
 *
 * Reuses `CompulsionSchema` and `ClanCompulsionSchema` from the dice module so
 * compulsion identifiers remain defined in a single place across the workspace.
 */
export const V5CompulsionMechanicsDataSchema = z.strictObject({
  scope: V5CompulsionScopeSchema,
  clan: RuleSlugSchema.optional(),
  compulsionKey: z.union([CompulsionSchema, ClanCompulsionSchema]).optional(),
  penaltyDice: z.int().min(0).max(10).optional(),
});

/**
 * Inferred TypeScript type for V5 compulsion mechanics data.
 */
export type V5CompulsionMechanicsData = z.infer<
  typeof V5CompulsionMechanicsDataSchema
>;
