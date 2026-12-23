import { z } from "zod";
import {
  DiceRollerType,
  DiceRollerTypeSchema,
  SnowflakeSchema,
  SplatSchema,
} from "@realm/common";

/**
 * Handler ID for `/roll` commands and custom ID routing.
 */
export const ROLL_HANDLER_ID = "roll";

/**
 * Steps in the stateless `/roll` workflow.
 */
export const RollWorkflowStep = {
  Builder: "builder",
  Result: "result",
} as const;

/**
 * Zod schema for validating roll workflow steps.
 */
export const RollWorkflowStepSchema = z.enum(RollWorkflowStep);

/**
 * Inferred TypeScript type for roll workflow steps.
 */
export type RollWorkflowStep = z.infer<typeof RollWorkflowStepSchema>;

/**
 * Interactive control identifiers for `/roll` builder and post-roll actions.
 */
export const RollControl = {
  // Stored Character Trait Selectors
  SelectAttributeMenu: "attr_menu",
  SelectSkillMenu: "skill_menu",
  SelectPhysicalTraitMenu: "physical_trait_menu",
  SelectSocialTraitMenu: "social_trait_menu",
  SelectMentalTraitMenu: "mental_trait_menu",
  ClearPool: "clear_pool",

  // Ad-Hoc Numeric Selectors
  SelectPoolSizeMenu: "pool_size_menu",
  SelectSecondaryDiceMenu: "secondary_dice_menu",

  // Shared Builder Selectors & Buttons
  SelectDifficultyMenu: "difficulty_menu",
  SelectSpecialRollMenu: "special_roll_menu",
  ExecuteRoll: "exec_roll",
  ToggleOption1: "toggle_opt_1",
  ToggleOption2: "toggle_opt_2",
  ToggleBloodSurge: "toggle_blood_surge",
  ToggleRouseCheck: "toggle_rouse_check",
  ToggleRollEffect: "toggle_roll_effect",
  OpenCustomModifierModal: "open_mod_modal",
  SubmitCustomModifierModal: "submit_mod_modal",
  OpenMoreOptionsModal: "open_more_options_modal",
  SubmitMoreOptionsModal: "submit_more_options_modal",
  SubmitGeneralDiceModal: "submit_general_modal",
  SubmitAdHocWakeModal: "submit_adhoc_wake",
  SubmitAdHocFrenzyModal: "submit_adhoc_frenzy",
  SubmitAdHocRemorseModal: "submit_adhoc_remorse",
  SubmitAdHocMendModal: "submit_adhoc_mend",

  // Post-Roll Interactive Controls
  WillpowerReroll: "wp_reroll",
  SelectRerollToggle: "select_reroll_toggle",
  SelectRerollMenu: "select_reroll_menu",
  RageWillpowerReroll: "rage_wp_reroll",
  ApplyBrutalGain: "brutal_gain",
  ResolveOverreach: "h5_overreach",
  ResolveDespair: "h5_despair",
} as const;

/**
 * Zod schema for validating roll control identifiers.
 */
export const RollControlSchema = z.enum(RollControl);

/**
 * Inferred TypeScript type for roll control identifiers.
 */
export type RollControl = z.infer<typeof RollControlSchema>;

/**
 * Special roll types available in the Special Rolls dropdown menu.
 */
export const SpecialRollType = {
  RouseCheck: "rouse_check",
  RouseReroll: "rouse_reroll",
  RemorseCheck: "remorse_check",
  FrenzyCheck: "frenzy_check",
  WakeRoll: "wake_roll",
  MendSuperficial: "mend_superficial",
  ResonanceRoll: "resonance_roll",
  CompulsionRoll: "compulsion_roll",
  RageCheck: "rage_check",
  DoubleRageCheck: "double_rage_check",
  RiteRoll: "rite_roll",
  InitiativeRoll: "initiative_roll",
  HunterOverreach: "hunter_overreach",
  HunterDespair: "hunter_despair",
  GeneralDiceModal: "general_dice_modal",
} as const;

/**
 * Zod schema for validating special roll dropdown options.
 */
export const SpecialRollTypeSchema = z.enum(SpecialRollType);

/**
 * Inferred TypeScript type for special roll dropdown options.
 */
export type SpecialRollType = z.infer<typeof SpecialRollTypeSchema>;

/**
 * Schema for `/roll` session state stored in PostgreSQL `interaction_sessions`.
 */
export const RollSessionStateDataSchema = z.object({
  characterId: SnowflakeSchema.optional(),
  rollerName: z.string().min(2).max(50),
  rollerType: DiceRollerTypeSchema.default(DiceRollerType.V5),
  splat: SplatSchema.optional(),
  selectedAttribute: z.string().optional(),
  selectedSkill: z.string().optional(),
  selectedTraits: z.array(z.string()).default([]).optional(),
  basePool: z.number().int().min(1).max(50).default(4),
  secondaryDice: z.number().int().min(0).max(10).default(1),
  difficulty: z.number().int().min(0).max(24).default(1),
  modifier: z.number().int().min(-20).max(20).default(0),
  comment: z.string().max(120).default(""),
  bloodSurge: z.boolean().default(false),
  bloodSurgeReroll: z.boolean().default(false).optional(),
  rouseCheck: z.boolean().default(false).optional(),
  rouseCheckReroll: z.boolean().default(false).optional(),
  specialty: z.boolean().default(false),
  willpowerAutoSuccess: z.boolean().default(false),
  roteAction: z.boolean().default(false),
  explodeThreshold: z.number().int().min(8).max(11).default(10),
  trainedParticipants: z.number().int().min(0).max(20).default(0),
  generalSides: z.number().int().min(2).max(1000).default(20),
  lastNormalDice: z.array(z.number().int()).default([]),
  lastSecondaryDice: z.array(z.number().int()).default([]),
  originalNormalDice: z.array(z.number().int()).optional(),
  originalSecondaryDice: z.array(z.number().int()).optional(),
  lastTotalSuccesses: z.number().int().default(0),
  lastRollTitle: z.string().optional(),
  lastOutcomeType: z.string().optional(),
  lastMargin: z.number().int().optional(),
  lastSpecialEffectsNote: z.string().optional(),
  traitFormula: z.string().optional(),
  rerollDiffText: z.string().optional(),
  rerollHungerWarning: z.string().optional(),
  rerollCount: z.number().int().default(0),
  rerollHistory: z.array(z.string()).default([]),
  totalHungerRerolled: z.number().int().default(0),
  showSelectRerollMenu: z.boolean().default(false),
  canWillpowerReroll: z.boolean().default(false),
  canRageWillpowerReroll: z.boolean().default(false),
  canBrutalGain: z.boolean().default(false),
  canChooseFate: z.boolean().default(false),
  lastActionBanner: z.string().optional(),
  excludedEffectIds: z.array(SnowflakeSchema).default([]).optional(),
  includedEffectIds: z.array(SnowflakeSchema).default([]).optional(),
});

/**
 * Inferred TypeScript type for `/roll` PostgreSQL session state.
 */
export type RollSessionStateData = z.infer<typeof RollSessionStateDataSchema>;
