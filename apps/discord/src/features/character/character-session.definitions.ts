import { z } from "zod";
import { SnowflakeSchema, SplatSchema } from "@realm/common";

/**
 * Steps in the stateless `/character` workflow.
 */
export const CharacterWorkflowStep = {
  ConfirmCreate: "confirm_create",
  SelectSplat: "select_splat",
  EditorHome: "editor_home",
  TraitsTab: "traits_tab",
  EffectsTab: "effects_tab",
  DeleteConfirm: "delete_confirm",
  Cancelled: "cancelled",
} as const;

/**
 * Zod schema for validating character workflow steps.
 */
export const CharacterWorkflowStepSchema = z.enum(CharacterWorkflowStep);

/**
 * Inferred TypeScript type for character workflow steps.
 */
export type CharacterWorkflowStep = z.infer<typeof CharacterWorkflowStepSchema>;

/**
 * Controls that can be triggered from the `/character` Components V2 views.
 */
export const CharacterControl = {
  // Creation Wizard
  ConfirmCreateYes: "confirm_yes",
  ConfirmCreateCancel: "confirm_cancel",
  SelectSplatMenu: "splat_menu",

  // Sheet Tabs
  TabTrackers: "tab_trackers",
  TabTraits: "tab_traits",
  TabEffects: "tab_effects",
  TabDelete: "tab_delete",
  ToggleEffectMenu: "toggle_effect_menu",

  // Character Deletion
  DeleteConfirmYes: "delete_confirm_yes",
  DeleteConfirmCancel: "delete_confirm_cancel",

  // 5th Edition Trackers (Quick Buttons & Legacy Controls)
  DecreaseHunger: "dec_hunger",
  IncreaseHunger: "inc_hunger",
  DecreaseWillpower: "dec_wp",
  IncreaseWillpower: "inc_wp",
  ShiftCrinos: "shift_crinos",
  ShiftHomid: "shift_homid",
  DecreaseRage: "dec_rage",
  IncreaseRage: "inc_rage",
  DecreaseDesperation: "dec_desp",
  IncreaseDesperation: "inc_desp",

  // 20th Edition Trackers
  SpendBlood: "spend_blood",
  SlakeBlood: "slake_blood",
  SpendWillpower: "spend_wp",
  RestoreWillpower: "restore_wp",

  // Dedicated Tracker Dropdown Menus
  HealthTrackerMenu: "health_menu",
  WillpowerTrackerMenu: "willpower_menu",
  SplatTrackerMenu: "splat_tracker_menu",

  // Actions & Modals
  QuickActionMenu: "quick_action",
  EditBioModal: "edit_bio_modal",
  EditTrackerTotalsModal: "edit_totals_modal",
} as const;

/**
 * Zod schema for validating character interaction control identifiers.
 */
export const CharacterControlSchema = z.enum(CharacterControl);

/**
 * Inferred TypeScript type for character interaction control identifiers.
 */
export type CharacterControl = z.infer<typeof CharacterControlSchema>;

/**
 * Values available in the Health Tracker dropdown menu.
 */
export const CharacterHealthAction = {
  TakeSuperficial: "health_take_sup",
  HealSuperficial: "health_heal_sup",
  TakeAggravated: "health_take_agg",
  HealAggravated: "health_heal_agg",
  TakeBashing: "health_take_bash",
  HealBashing: "health_heal_bash",
  TakeLethal: "health_take_lethal",
  HealLethal: "health_heal_lethal",
  OpenTotalsModal: "open_totals_modal",
} as const;

/**
 * Zod schema for Health Tracker dropdown actions.
 */
export const CharacterHealthActionSchema = z.enum(CharacterHealthAction);

/**
 * Inferred TypeScript type for Health Tracker dropdown actions.
 */
export type CharacterHealthAction = z.infer<typeof CharacterHealthActionSchema>;

/**
 * Values available in the Willpower Tracker dropdown menu.
 */
export const CharacterWillpowerAction = {
  TakeSuperficial: "wp_take_sup",
  HealSuperficial: "wp_heal_sup",
  TakeAggravated: "wp_take_agg",
  HealAggravated: "wp_heal_agg",
  SpendTemporary: "wp_spend_temp",
  RestoreTemporary: "wp_restore_temp",
  OpenTotalsModal: "open_totals_modal",
} as const;

/**
 * Zod schema for Willpower Tracker dropdown actions.
 */
export const CharacterWillpowerActionSchema = z.enum(CharacterWillpowerAction);

/**
 * Inferred TypeScript type for Willpower Tracker dropdown actions.
 */
export type CharacterWillpowerAction = z.infer<
  typeof CharacterWillpowerActionSchema
>;

/**
 * Values available in the Humanity / Splat Tracker dropdown menu.
 */
export const CharacterSplatTrackerAction = {
  AddStain: "splat_add_stain",
  RemoveStain: "splat_remove_stain",
  GainHumanity: "splat_gain_humanity",
  LoseHumanity: "splat_lose_humanity",
  ShiftHomid: "splat_shift_homid",
  ShiftGlabro: "splat_shift_glabro",
  ShiftCrinos: "splat_shift_crinos",
  ShiftHispo: "splat_shift_hispo",
  ShiftLupus: "splat_shift_lupus",
  GainHarano: "splat_gain_harano",
  LoseHarano: "splat_lose_harano",
  GainHauglosk: "splat_gain_hauglosk",
  LoseHauglosk: "splat_lose_hauglosk",
  IncreaseDanger: "splat_inc_danger",
  DecreaseDanger: "splat_dec_danger",
  ToggleDespair: "splat_toggle_despair",
  SpendBlood: "splat_spend_blood",
  SlakeBlood: "splat_slake_blood",
  GainQuintessence: "splat_gain_quint",
  SpendQuintessence: "splat_spend_quint",
  GainParadox: "splat_gain_paradox",
  MitigateParadox: "splat_mitigate_paradox",
  GainGlamour: "splat_gain_glamour",
  SpendGlamour: "splat_spend_glamour",
  GainNightmare: "splat_gain_nightmare",
} as const;

/**
 * Zod schema for Humanity / Splat Tracker dropdown actions.
 */
export const CharacterSplatTrackerActionSchema = z.enum(
  CharacterSplatTrackerAction
);

/**
 * Inferred TypeScript type for Humanity / Splat Tracker dropdown actions.
 */
export type CharacterSplatTrackerAction = z.infer<
  typeof CharacterSplatTrackerActionSchema
>;

/**
 * Quick action values available in the Character Editor general & rolling dropdown menu.
 */
export const CharacterQuickAction = {
  RouseCheck: "rouse_check",
  MendSuperficial: "mend_superficial",
  RemorseCheck: "remorse_check",
  FrenzyCheck: "frenzy_check",
  WakeRoll: "wake_roll",
  RageCheck: "rage_check",
  InitiativeRoll: "initiative_roll",
  ShiftCrinos: "shift_crinos",
  ShiftHomid: "shift_homid",
  HealDamage: "heal_damage",
  OpenBioModal: "open_bio_modal",
  OpenTotalsModal: "open_totals_modal",
} as const;

/**
 * Zod schema for validating quick action dropdown selections.
 */
export const CharacterQuickActionSchema = z.enum(CharacterQuickAction);

/**
 * Inferred TypeScript type for quick action dropdown selections.
 */
export type CharacterQuickAction = z.infer<typeof CharacterQuickActionSchema>;

/**
 * Active tab displayed on the character sheet dashboard.
 */
export const CharacterSheetTab = {
  Trackers: "trackers",
  Traits: "traits",
  Effects: "effects",
  Delete: "delete",
} as const;

/**
 * Zod schema for character sheet tabs.
 */
export const CharacterSheetTabSchema = z.enum(CharacterSheetTab);

/**
 * Inferred TypeScript type for character sheet tabs.
 */
export type CharacterSheetTab = z.infer<typeof CharacterSheetTabSchema>;

/**
 * Schema for character session context stored inside PostgreSQL
 * `interaction_sessions` JSONB column during `/character` flows.
 */
export const CharacterSessionStateDataSchema = z.object({
  characterId: SnowflakeSchema.optional(),
  characterName: z.string().min(2).max(50),
  splat: SplatSchema.optional(),
  activeTab: CharacterSheetTabSchema.default(CharacterSheetTab.Trackers),
  concept: z.string().max(100).default("Unwritten Soul"),
  ambition: z.string().max(150).default("Survive the night"),
  lastActionBanner: z.string().optional(),
});

/**
 * Inferred TypeScript type for the `/character` PostgreSQL session state.
 */
export type CharacterSessionStateData = z.infer<
  typeof CharacterSessionStateDataSchema
>;
