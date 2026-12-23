/**
 * Canonical enumerations for the Modular Character Effect System.
 *
 * Uses the repository's strict Zod 4 `as const` object pattern.
 *
 * @packageDocumentation
 */

import { z } from "zod";

/**
 * Origin source type for an effect definition template.
 */
export const EffectSourceKind = {
  Content: "content",
  Custom: "custom",
  Inline: "inline",
  System: "system",
} as const;
export const EffectSourceKindSchema = z.enum(EffectSourceKind);
export type EffectSourceKind = z.infer<typeof EffectSourceKindSchema>;

/**
 * Semantic classification for effect definitions (display grouping & filtering).
 */
export const EffectCategory = {
  Condition: "condition",
  Buff: "buff",
  Debuff: "debuff",
  Merit: "merit",
  Flaw: "flaw",
  Advantage: "advantage",
  Background: "background",
  Power: "power",
  Form: "form",
  Bane: "bane",
  Compulsion: "compulsion",
  Equipment: "equipment",
  System: "system",
  Custom: "custom",
} as const;
export const EffectCategorySchema = z.enum(EffectCategory);
export type EffectCategory = z.infer<typeof EffectCategorySchema>;

/**
 * Deterministic evaluation phase ordering inside the effect pipeline.
 */
export const EvaluationPhase = {
  BaseTraits: "base_traits",
  DerivedStats: "derived_stats",
  RollModifiers: "roll_modifiers",
} as const;
export const EvaluationPhaseSchema = z.enum(EvaluationPhase);
export type EvaluationPhase = z.infer<typeof EvaluationPhaseSchema>;

/**
 * Mathematical operation used by sheet modifiers against numeric targets.
 */
export const SheetModifierOp = {
  Add: "add",
  Multiply: "multiply",
  Upgrade: "upgrade",
  Downgrade: "downgrade",
  Override: "override",
} as const;
export const SheetModifierOpSchema = z.enum(SheetModifierOp);
export type SheetModifierOp = z.infer<typeof SheetModifierOpSchema>;

/**
 * Dice roll property targeted by a numeric roll modifier.
 */
export const RollModifierTarget = {
  Pool: "pool",
  Difficulty: "difficulty",
  AutoSuccesses: "auto_successes",
  SecondaryDice: "secondary_dice",
  ExplodeThreshold: "explode_threshold",
} as const;
export const RollModifierTargetSchema = z.enum(RollModifierTarget);
export type RollModifierTarget = z.infer<typeof RollModifierTargetSchema>;

/**
 * Mathematical operation used by numeric roll modifiers.
 */
export const RollModifierOp = {
  Add: "add",
  Multiply: "multiply",
  Override: "override",
} as const;
export const RollModifierOpSchema = z.enum(RollModifierOp);
export type RollModifierOp = z.infer<typeof RollModifierOpSchema>;

/**
 * Rule flags that modifiers can toggle during dice resolution.
 */
export const RollRuleFlag = {
  GrantSpecialty: "grant_specialty",
  RouseReroll: "rouse_reroll",
  RageReroll: "rage_reroll",
  ForceRote: "force_rote",
  IgnoreWoundPenalty: "ignore_wound_penalty",
  CancelOnes: "cancel_ones",
  NoCancelOnes: "no_cancel_ones",
} as const;
export const RollRuleFlagSchema = z.enum(RollRuleFlag);
export type RollRuleFlag = z.infer<typeof RollRuleFlagSchema>;

/**
 * Default inclusion policy for roll modifiers when matched.
 * Callers (e.g. dice roller UI) may override this per roll.
 */
export const ApplicationMode = {
  Auto: "auto",
  Optional: "optional",
  Manual: "manual",
} as const;
export const ApplicationModeSchema = z.enum(ApplicationMode);
export type ApplicationMode = z.infer<typeof ApplicationModeSchema>;

/**
 * How duplicate instances sharing the same `stackKey` behave when applied.
 */
export const StackingPolicy = {
  Stack: "stack",
  Refresh: "refresh",
  IncrementStacks: "increment_stacks",
  IgnoreIfPresent: "ignore_if_present",
} as const;
export const StackingPolicySchema = z.enum(StackingPolicy);
export type StackingPolicy = z.infer<typeof StackingPolicySchema>;

/**
 * Duration tracking strategy for an effect instance.
 */
export const DurationKind = {
  Permanent: "permanent",
  Manual: "manual",
  Rounds: "rounds",
  Uses: "uses",
  Narrative: "narrative",
  Until: "until",
} as const;
export const DurationKindSchema = z.enum(DurationKind);
export type DurationKind = z.infer<typeof DurationKindSchema>;

/**
 * Narrative timeframe scopes for expiry cascades (`story` > `session` > `night` > `scene`).
 */
export const NarrativeScope = {
  Scene: "scene",
  Night: "night",
  Session: "session",
  Story: "story",
} as const;
export const NarrativeScopeSchema = z.enum(NarrativeScope);
export type NarrativeScope = z.infer<typeof NarrativeScopeSchema>;

/**
 * Timing boundary when round-based durations decrement in combat trackers.
 */
export const CombatTickTiming = {
  StartOfTurn: "start_of_turn",
  EndOfTurn: "end_of_turn",
  EndOfRound: "end_of_round",
} as const;
export const CombatTickTimingSchema = z.enum(CombatTickTiming);
export type CombatTickTiming = z.infer<typeof CombatTickTimingSchema>;

/**
 * Lifecycle events that can fire effect triggers.
 */
export const TriggerEventType = {
  RollSuccess: "roll_success",
  RollCritical: "roll_critical",
  RollMessyCritical: "roll_messy_critical",
  RollFailure: "roll_failure",
  RollBestialFailure: "roll_bestial_failure",
  RollBotch: "roll_botch",
  RollAny: "roll_any",
  CombatTurnStart: "combat_turn_start",
  CombatTurnEnd: "combat_turn_end",
  TrackerOverflow: "tracker_overflow",
} as const;
export const TriggerEventTypeSchema = z.enum(TriggerEventType);
export type TriggerEventType = z.infer<typeof TriggerEventTypeSchema>;

/**
 * Policy defining how tracker damage behaves when effective tracker capacity drops below current damage.
 */
export const TrackerOverflowPolicy = {
  Keep: "keep",
  Clamp: "clamp",
  ConvertToAggravated: "convert_to_aggravated",
} as const;
export const TrackerOverflowPolicySchema = z.enum(TrackerOverflowPolicy);
export type TrackerOverflowPolicy = z.infer<typeof TrackerOverflowPolicySchema>;

/**
 * How an effect attachment is bound to its owning feature (Merit, Flaw, Power, Form, Equipment).
 */
export const EffectAttachmentBinding = {
  Bound: "bound",
  OnActivate: "on_activate",
  OnTrigger: "on_trigger",
} as const;
export const EffectAttachmentBindingSchema = z.enum(EffectAttachmentBinding);
export type EffectAttachmentBinding = z.infer<
  typeof EffectAttachmentBindingSchema
>;

/**
 * Target recipient scope when activating or triggering an attached effect.
 */
export const EffectTargetScope = {
  Self: "self",
  Other: "other",
  Both: "both",
} as const;
export const EffectTargetScopeSchema = z.enum(EffectTargetScope);
export type EffectTargetScope = z.infer<typeof EffectTargetScopeSchema>;

/**
 * Origin classification explaining what attached an active effect to a character.
 */
export const EffectOriginKind = {
  Manual: "manual",
  Merit: "merit",
  Flaw: "flaw",
  Advantage: "advantage",
  Background: "background",
  Power: "power",
  Form: "form",
  Bane: "bane",
  Compulsion: "compulsion",
  Roll: "roll",
  Combat: "combat",
  Equipment: "equipment",
  Overflow: "overflow",
  System: "system",
} as const;
export const EffectOriginKindSchema = z.enum(EffectOriginKind);
export type EffectOriginKind = z.infer<typeof EffectOriginKindSchema>;

/**
 * Persistence ownership scope for custom homebrew effect templates stored in the database.
 */
export const CustomEffectScope = {
  Chronicle: "chronicle",
  User: "user",
} as const;
export const CustomEffectScopeSchema = z.enum(CustomEffectScope);
export type CustomEffectScope = z.infer<typeof CustomEffectScopeSchema>;

/**
 * Non-fatal diagnostic codes emitted during effect resolution.
 */
export const EffectDiagnosticCode = {
  UnresolvedReference: "unresolved_reference",
  CycleDetected: "cycle_detected",
  ExpressionError: "expression_error",
  DivisionByZero: "division_by_zero",
  Clamped: "clamped",
} as const;
export const EffectDiagnosticCodeSchema = z.enum(EffectDiagnosticCode);
export type EffectDiagnosticCode = z.infer<typeof EffectDiagnosticCodeSchema>;
