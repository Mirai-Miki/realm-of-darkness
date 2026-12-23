/**
 * Runtime active effect instances, resolved value traces, roll context DTOs,
 * and custom effect database record contracts.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { SplatSchema } from "../character/character.definitions";
import { DiceRollerTypeSchema } from "../chronicle.definitions";
import { SnowflakeSchema } from "../primitives";
import {
  CombatTickTiming,
  CombatTickTimingSchema,
  CustomEffectScopeSchema,
  DurationKind,
  EffectAttachmentBindingSchema,
  EffectDiagnosticCodeSchema,
  EffectOriginKind,
  EffectOriginKindSchema,
  NarrativeScopeSchema,
  RollModifierOpSchema,
  RollModifierTargetSchema,
  RollRuleFlagSchema,
  SheetModifierOpSchema,
  TrackerOverflowPolicySchema,
} from "./effect-enums.definitions";
import {
  EffectDefinitionDataSchema,
  EffectDefinitionRefDataSchema,
} from "./effect-definition.definitions";
import { EffectModifierDataSchema } from "./effect-modifier.definitions";

/**
 * Runtime duration state tracked on an attached active effect instance.
 */
export const ActiveEffectDurationStateDataSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal(DurationKind.Permanent) }),
    z.object({ kind: z.literal(DurationKind.Manual) }),
    z.object({
      kind: z.literal(DurationKind.Rounds),
      totalRounds: z.int().min(1),
      remainingRounds: z.int().min(0),
      tickTiming: CombatTickTimingSchema.default(CombatTickTiming.EndOfTurn),
      combatTrackerId: SnowflakeSchema.optional(),
      turnOwnerCharacterId: SnowflakeSchema.optional(),
    }),
    z.object({
      kind: z.literal(DurationKind.Uses),
      totalUses: z.int().min(1),
      remainingUses: z.int().min(0),
      consumeOnSelectors: z.array(z.string().min(1).max(80)).default(["all"]),
    }),
    z.object({
      kind: z.literal(DurationKind.Narrative),
      scope: NarrativeScopeSchema,
    }),
    z.object({
      kind: z.literal(DurationKind.Until),
      expiresAt: z.iso.datetime(),
    }),
  ]
);
export type ActiveEffectDurationStateData = z.infer<
  typeof ActiveEffectDurationStateDataSchema
>;

/**
 * Provenance metadata describing what attached an active effect instance.
 */
export const ActiveEffectOriginDataSchema = z.object({
  kind: EffectOriginKindSchema.default(EffectOriginKind.Manual),
  binding: EffectAttachmentBindingSchema.optional(),
  sourceId: z.string().max(160).optional(),
  sourceInstanceId: z.string().max(160).optional(),
  sourceName: z.string().max(100).optional(),
  appliedByUserId: SnowflakeSchema.optional(),
});
export type ActiveEffectOriginData = z.infer<
  typeof ActiveEffectOriginDataSchema
>;

/**
 * Runtime overrides applied on top of an effect definition for a specific instance.
 */
export const ActiveEffectOverridesDataSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(1500).optional(),
  modifiers: z.array(EffectModifierDataSchema).optional(),
});
export type ActiveEffectOverridesData = z.infer<
  typeof ActiveEffectOverridesDataSchema
>;

/**
 * Active effect instance persisted inside a character sheet's JSONB `activeEffects` array.
 */
export const ActiveEffectInstanceDataSchema = z.object({
  id: SnowflakeSchema,
  definitionRef: EffectDefinitionRefDataSchema.optional(),
  inlineDefinition: EffectDefinitionDataSchema.optional(),
  overrides: ActiveEffectOverridesDataSchema.optional(),
  cachedName: z.string().min(1).max(100),
  enabled: z.boolean().default(true),
  stacks: z.int().min(1).max(20).default(1),
  duration: ActiveEffectDurationStateDataSchema,
  origin: ActiveEffectOriginDataSchema.default({
    kind: EffectOriginKind.Manual,
  }),
  contextValues: z.record(z.string(), z.number().finite()).default({}),
  appliedAt: z.iso.datetime(),
  notes: z.string().max(300).optional(),
});
export type ActiveEffectInstanceData = z.infer<
  typeof ActiveEffectInstanceDataSchema
>;

/**
 * Audit trace describing a single modifier contribution to a resolved numeric stat.
 */
export const EffectiveContributionDataSchema = z.object({
  effectId: SnowflakeSchema,
  effectName: z.string(),
  slug: z.string().optional(),
  label: z.string(),
  op: SheetModifierOpSchema,
  value: z.number().finite(),
  stackGroup: z.string().optional(),
  suppressed: z.boolean().default(false),
  ignoredByStacking: z.boolean().default(false),
});
export type EffectiveContributionData = z.infer<
  typeof EffectiveContributionDataSchema
>;

/**
 * Fully resolved numeric value paired with its base value and complete audit trace.
 */
export const EffectiveNumericValueDataSchema = z.object({
  path: z.string(),
  base: z.number().finite(),
  effective: z.number().finite(),
  delta: z.number().finite(),
  contributions: z.array(EffectiveContributionDataSchema),
});
export type EffectiveNumericValueData = z.infer<
  typeof EffectiveNumericValueDataSchema
>;

/**
 * Non-fatal diagnostic emitted by the resolution or expression engine.
 */
export const EffectDiagnosticDataSchema = z.object({
  code: EffectDiagnosticCodeSchema,
  message: z.string(),
  effectId: SnowflakeSchema.optional(),
  path: z.string().optional(),
});
export type EffectDiagnosticData = z.infer<typeof EffectDiagnosticDataSchema>;

/**
 * Structured event emitted when tracker damage overflows effective capacity.
 */
export const TrackerOverflowEventDataSchema = z.object({
  tracker: z.string().min(1).max(64),
  policy: TrackerOverflowPolicySchema,
  previousMax: z.number().int(),
  newMax: z.number().int(),
  overflowAmount: z.number().int().min(0),
  convertedToAggravated: z.number().int().min(0).default(0),
  clampedAmount: z.number().int().min(0).default(0),
});
export type TrackerOverflowEventData = z.infer<
  typeof TrackerOverflowEventDataSchema
>;

/**
 * Context describing the dice roll currently being built or executed.
 */
export const RollContextDataSchema = z.object({
  characterId: SnowflakeSchema.optional(),
  splat: SplatSchema.optional(),
  rollerType: DiceRollerTypeSchema,
  rollKind: z.string().min(1).max(64).default("standard"),
  traits: z.array(z.string().min(1).max(80)).default([]),
  tags: z.array(z.string().min(1).max(80)).default([]),
  targetTags: z.array(z.string().min(1).max(80)).optional(),
});
export type RollContextData = z.infer<typeof RollContextDataSchema>;

/**
 * Per-roll caller-owned overrides controlling inclusion/exclusion of matched modifiers.
 */
export const RollEvaluationOverridesDataSchema = z.object({
  excludedEffectIds: z.array(SnowflakeSchema).default([]),
  includedEffectIds: z.array(SnowflakeSchema).default([]),
  excludedModifierSlugs: z.array(z.string().min(1).max(80)).default([]),
});
export type RollEvaluationOverridesData = z.infer<
  typeof RollEvaluationOverridesDataSchema
>;

/**
 * Evaluated roll modifier record returned for breakdowns and toggle UIs.
 */
export const EvaluatedRollModifierDataSchema = z.object({
  effectId: SnowflakeSchema,
  effectName: z.string(),
  slug: z.string().optional(),
  label: z.string(),
  target: RollModifierTargetSchema.optional(),
  op: RollModifierOpSchema.optional(),
  value: z.number().finite().optional(),
  flag: RollRuleFlagSchema.optional(),
  applicationMode: z.enum(["auto", "optional", "manual"]),
  stackGroup: z.string().optional(),
  selectors: z.array(z.string()),
  ignoredByStacking: z.boolean().default(false),
});
export type EvaluatedRollModifierData = z.infer<
  typeof EvaluatedRollModifierDataSchema
>;

/**
 * Boolean rule flags aggregated from active roll modifiers.
 */
export const RollEvaluationFlagsDataSchema = z.object({
  grantSpecialty: z.boolean().default(false),
  rouseReroll: z.boolean().default(false),
  rageReroll: z.boolean().default(false),
  forceRote: z.boolean().default(false),
  ignoreWoundPenalty: z.boolean().default(false),
  cancelOnes: z.boolean().optional(),
});
export type RollEvaluationFlagsData = z.infer<
  typeof RollEvaluationFlagsDataSchema
>;

/**
 * Result of Phase 3 roll modifier evaluation.
 */
export const RollEvaluationResultDataSchema = z.object({
  poolDelta: z.number().finite(),
  difficultyDelta: z.number().finite(),
  autoSuccesses: z.number().finite(),
  secondaryDiceDelta: z.number().finite(),
  explodeThresholdOverride: z.number().int().min(8).max(11).optional(),
  flags: RollEvaluationFlagsDataSchema,
  appliedModifiers: z.array(EvaluatedRollModifierDataSchema),
  availableOptionalModifiers: z.array(EvaluatedRollModifierDataSchema),
  excludedModifiers: z.array(EvaluatedRollModifierDataSchema),
  suppressedModifiers: z.array(EvaluatedRollModifierDataSchema),
  matchedSelectors: z.array(z.string()),
  breakdown: z.array(z.string()),
});
export type RollEvaluationResultData = z.infer<
  typeof RollEvaluationResultDataSchema
>;

/**
 * Persisted custom homebrew effect definition record stored in PostgreSQL.
 */
export const CustomEffectRecordDataSchema = z.object({
  id: SnowflakeSchema,
  slug: z.string().min(1).max(160),
  scope: CustomEffectScopeSchema,
  chronicleId: SnowflakeSchema.nullable().default(null),
  creatorUserId: SnowflakeSchema,
  splats: z.array(SplatSchema).nullable().default(null),
  definition: EffectDefinitionDataSchema,
  createdAt: z.date().default(() => new Date()),
  lastUpdated: z.date().default(() => new Date()),
});
export type CustomEffectRecordData = z.infer<
  typeof CustomEffectRecordDataSchema
>;
