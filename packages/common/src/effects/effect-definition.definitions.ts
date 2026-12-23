/**
 * Source-agnostic EffectDefinition and Feature Attachment schemas.
 *
 * Used identically for official `@realm/content` MDX frontmatter, PostgreSQL
 * homebrew records, inline ad-hoc definitions, and feature attachments
 * (Merits, Flaws, Discipline Powers, Forms, Equipment).
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { SplatSchema } from "../character/character.definitions";
import {
  CombatTickTiming,
  CombatTickTimingSchema,
  DurationKind,
  DurationKindSchema,
  EffectAttachmentBinding,
  EffectAttachmentBindingSchema,
  EffectCategory,
  EffectCategorySchema,
  EffectSourceKind,
  EffectSourceKindSchema,
  EffectTargetScope,
  EffectTargetScopeSchema,
  NarrativeScopeSchema,
  StackingPolicy,
  StackingPolicySchema,
  TriggerEventTypeSchema,
} from "./effect-enums.definitions";
import {
  EffectModifierDataSchema,
  EffectValueExpressionSchema,
} from "./effect-modifier.definitions";
import { EffectPredicateSchema } from "./effect-predicate.definitions";

/**
 * Duration template specification stored on effect definitions and attachment overrides.
 */
export const EffectDurationSpecDataSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal(DurationKind.Permanent) }),
  z.object({ kind: z.literal(DurationKind.Manual) }),
  z.object({
    kind: z.literal(DurationKind.Rounds),
    rounds: EffectValueExpressionSchema,
    tickTiming: CombatTickTimingSchema.default(CombatTickTiming.EndOfTurn),
  }),
  z.object({
    kind: z.literal(DurationKind.Uses),
    uses: EffectValueExpressionSchema,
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
]);
export type EffectDurationSpecData = z.infer<
  typeof EffectDurationSpecDataSchema
>;

/**
 * Reference pointing to an external effect definition (static content, custom DB, or system).
 */
export const EffectDefinitionRefDataSchema = z.object({
  source: EffectSourceKindSchema,
  refId: z.string().min(1).max(160),
});
export type EffectDefinitionRefData = z.infer<
  typeof EffectDefinitionRefDataSchema
>;

/**
 * Trigger rule causing an effect or feature event to apply another effect or expire itself.
 */
export const EffectTriggerDataSchema = z.object({
  event: TriggerEventTypeSchema,
  minMargin: z.int().optional(),
  predicate: z.array(EffectPredicateSchema).default([]),
  action: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("apply_effect"),
      effectRefId: z.string().min(1).max(160),
      sourceKind: EffectSourceKindSchema.default(EffectSourceKind.Content),
      target: EffectTargetScopeSchema.default(EffectTargetScope.Self),
    }),
    z.object({
      type: z.literal("expire_self"),
    }),
  ]),
});
export type EffectTriggerData = z.infer<typeof EffectTriggerDataSchema>;

/**
 * Canonical immutable blueprint describing what an effect does.
 */
export const EffectDefinitionDataSchema = z.object({
  slug: z.string().min(1).max(160),
  name: z.string().min(1).max(100),
  description: z.string().max(1500).default(""),
  category: EffectCategorySchema.default(EffectCategory.Custom),
  splats: z.array(SplatSchema).optional(),
  defaultDuration: EffectDurationSpecDataSchema.default({
    kind: DurationKind.Manual,
  }),
  stacking: StackingPolicySchema.default(StackingPolicy.Refresh),
  stackKey: z.string().min(1).max(120).optional(),
  maxStacks: z.int().min(1).max(20).default(1),
  toggleable: z.boolean().default(true),
  defaultEnabled: z.boolean().default(true),
  tags: z.array(z.string().min(1).max(64)).default([]),
  modifiers: z.array(EffectModifierDataSchema).default([]),
  triggers: z.array(EffectTriggerDataSchema).default([]),
  sourceRef: z.string().max(120).optional(),
});
export type EffectDefinitionData = z.infer<typeof EffectDefinitionDataSchema>;

/**
 * First-class attachment descriptor linking Merits, Flaws, Powers, Forms, or Equipment
 * directly to static or custom effects.
 *
 * - `bound`: Applied automatically when the owning feature is added and removed when it is removed.
 * - `on_activate`: Applied when the owning feature/power is activated (may target self, other, or both).
 * - `on_trigger`: Applied only when the configured trigger event fires.
 */
export const EffectAttachmentDataSchema = z
  .object({
    binding: EffectAttachmentBindingSchema.default(
      EffectAttachmentBinding.Bound
    ),
    target: EffectTargetScopeSchema.default(EffectTargetScope.Self),
    definitionRef: EffectDefinitionRefDataSchema.optional(),
    inlineDefinition: EffectDefinitionDataSchema.optional(),
    durationOverride: EffectDurationSpecDataSchema.optional(),
    trigger: z
      .object({
        event: TriggerEventTypeSchema,
        minMargin: z.int().optional(),
        predicate: z.array(EffectPredicateSchema).default([]),
      })
      .optional(),
  })
  .refine(
    (data) =>
      data.definitionRef !== undefined || data.inlineDefinition !== undefined,
    {
      message:
        "EffectAttachment must specify either definitionRef or inlineDefinition",
    }
  );
export type EffectAttachmentData = z.infer<typeof EffectAttachmentDataSchema>;

export { DurationKindSchema };
