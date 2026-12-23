/**
 * Vampire: The Masquerade 5th Edition - Dice Contracts
 *
 * Service-level contracts for V5 dice mechanics.
 */

import { z } from "zod";

// ============================================================================
// Standard Roll Service Contracts
// ============================================================================

export const V5DiceInputSchema = z.object({
  pool: z.int().min(0).max(50),
  hunger: z.int().min(0).max(5).default(0),
  difficulty: z.int().min(1).max(20).default(1),
  specialty: z.boolean().default(false),
  bloodSurge: z.int().min(0).max(10).optional(),
});
export type V5Dice = z.infer<typeof V5DiceInputSchema>;

export const V5DiceResultType = {
  BestialFailure: "bestialFailure",
  TotalFailure: "totalFailure",
  Failure: "failure",
  Success: "success",
  MessyCritical: "messyCritical",
  Critical: "critical",
} as const;
export const V5DiceResultTypeField = z.enum(V5DiceResultType);
export type V5DiceResultType = z.infer<typeof V5DiceResultTypeField>;

export const BloodSurgeResultSchema = z.object({
  diceAdded: z.int().min(1).max(6),
  bloodPotency: z.int().min(0).max(10),
});
export type BloodSurgeResult = z.infer<typeof BloodSurgeResultSchema>;

export const V5DiceResultSchema = z.object({
  pool: z.int(),
  normalDice: z.int(),
  hungerDice: z.int(),
  difficulty: z.int(),

  blackDice: z.array(z.int().min(1).max(10)),
  redDice: z.array(z.int().min(1).max(10)),
  rerollHistory: z.array(z.string()).default([]),

  successes: z.int().min(0),
  criticalPairs: z.int().min(0),
  margin: z.int(),

  messyCritical: z.boolean(),
  bestialFailure: z.boolean(),
  totalFailure: z.boolean(),

  resultType: V5DiceResultTypeField,

  bloodSurge: BloodSurgeResultSchema.optional(),

  canReroll: z.boolean(),
  failedDiceIndices: z.array(z.int()).default([]),
});
export type V5DiceResult = z.infer<typeof V5DiceResultSchema>;

export const V5RerollDiceSchema = z.object({
  diceIndices: z.array(z.int()).optional(),
  hungerDiceIndices: z.array(z.int()).optional(),
  originalRoll: V5DiceResultSchema,
});
export type V5RerollDice = z.infer<typeof V5RerollDiceSchema>;

// ============================================================================
// Rouse Check Service Contracts
// ============================================================================

export const V5RouseDiceSchema = z.object({
  reroll: z.boolean().default(false),
});
export type V5RouseDice = z.infer<typeof V5RouseDiceSchema>;

export const V5RouseResultSchema = z.object({
  die: z.int().min(1).max(10),
  rerollDie: z.int().min(1).max(10).optional(),
  passed: z.boolean(),
  hungerGained: z.int().min(0).max(1),
});
export type V5RouseResult = z.infer<typeof V5RouseResultSchema>;

// ============================================================================
// Remorse Dice Service Contracts
// ============================================================================

export const V5RemorseDiceSchema = z.object({
  humanity: z.int().min(0).max(10),
  stains: z.int().min(0).max(10),
});
export type V5RemorseDice = z.infer<typeof V5RemorseDiceSchema>;

export const V5RemorseResultSchema = z.object({
  pool: z.int().min(0),
  dice: z.array(z.int().min(1).max(10)),
  successes: z.int().min(0),
  passed: z.boolean(),
  stainsRemoved: z.int().min(0),
  humanityLost: z.int().min(0).max(1),
  newHumanity: z.int().min(0).max(10),
  newStains: z.int().min(0).max(10),
});
export type V5RemorseResult = z.infer<typeof V5RemorseResultSchema>;

// ============================================================================
// Frenzy Check Service Contracts
// ============================================================================

export const V5FrenzyDiceSchema = z.object({
  humanity: z.int().min(0).max(10),
  undamagedWillpower: z.int().min(0).max(20),
  modifier: z.int().min(-20).max(20).default(0),
  difficulty: z.int().min(1).max(20).default(2),
});
export type V5FrenzyDice = z.infer<typeof V5FrenzyDiceSchema>;

// ============================================================================
// Wake for the Night Service Contracts
// ============================================================================

export const V5WakeDiceSchema = z.object({
  currentHunger: z.int().min(0).max(5),
  humanity: z.int().min(0).max(10).default(7),
  resolve: z.int().min(1).max(10).default(2),
  composure: z.int().min(1).max(10).default(2),
  healAgg: z.boolean().default(false),
  blushOfLife: z.boolean().default(false),
  healWillpower: z.boolean().default(false),
});
export type V5WakeDice = z.infer<typeof V5WakeDiceSchema>;

export const V5WakeResultSchema = z.object({
  wakeRouse: V5RouseResultSchema,
  healAggChecks: z.array(V5RouseResultSchema).default([]),
  healAggSkipped: z.boolean().default(false),
  aggravatedHealed: z.int().min(0).max(1).default(0),
  blushOfLifeCheck: V5RouseResultSchema.optional(),
  blushOfLifeSkipped: z.boolean().default(false),
  willpowerHealed: z.int().min(0).default(0),
  hungerBefore: z.int().min(0).max(5),
  hungerAfter: z.int().min(0).max(5),
  hungerGained: z.int().min(0),
  inTorpor: z.boolean().default(false),
});
export type V5WakeResult = z.infer<typeof V5WakeResultSchema>;

// ============================================================================
// Heal Superficial Service Contracts
// ============================================================================

export const V5DamageType = {
  Health: "health",
  Willpower: "willpower",
} as const;
export const V5DamageTypeSchema = z.enum(V5DamageType);
export type V5DamageType = z.infer<typeof V5DamageTypeSchema>;

export const V5HealSuperficialDiceSchema = z.object({
  damageType: V5DamageTypeSchema.default(V5DamageType.Health),
  bloodPotency: z.int().min(0).max(10).default(1),
  currentHunger: z.int().min(0).max(5).default(1),
});
export type V5HealSuperficialDice = z.infer<typeof V5HealSuperficialDiceSchema>;

export const V5HealSuperficialResultSchema = z.object({
  damageType: V5DamageTypeSchema,
  skippedAtMaxHunger: z.boolean(),
  rouseCheck: V5RouseResultSchema.optional(),
  healAmount: z.int().min(0),
  hungerBefore: z.int().min(0).max(5),
  hungerAfter: z.int().min(0).max(5),
});
export type V5HealSuperficialResult = z.infer<
  typeof V5HealSuperficialResultSchema
>;

// ============================================================================
// Resonance Dice Service Contracts
// ============================================================================

export const V5ResonanceType = {
  Choleric: "Choleric",
  Melancholy: "Melancholy",
  Phlegmatic: "Phlegmatic",
  Sanguine: "Sanguine",
  Animal: "Animal",
  Empty: "Empty",
} as const;
export const V5ResonanceTypeSchema = z.enum(V5ResonanceType);
export type V5ResonanceType = z.infer<typeof V5ResonanceTypeSchema>;

export const V5TemperamentType = {
  Negligible: "Negligible",
  Fleeting: "Fleeting",
  Intense: "Intense",
  Acute: "Acute",
} as const;
export const V5TemperamentTypeSchema = z.enum(V5TemperamentType);
export type V5TemperamentType = z.infer<typeof V5TemperamentTypeSchema>;

export const V5ResonanceDiceSchema = z.object({
  resonance: V5ResonanceTypeSchema.optional(),
  temperament: V5TemperamentTypeSchema.optional(),
  minTemperament: z.boolean().default(false),
  excludeEmpty: z.boolean().default(false),
});
export type V5ResonanceDice = z.infer<typeof V5ResonanceDiceSchema>;

export const V5ResonanceResultSchema = z.object({
  resonanceDie: z.int().min(1).max(10).optional(),
  temperamentDie: z.int().min(1).max(10).optional(),
  resonance: V5ResonanceTypeSchema,
  temperament: V5TemperamentTypeSchema,
  disciplines: z.string(),
  emotions: z.string(),
});
export type V5ResonanceResult = z.infer<typeof V5ResonanceResultSchema>;

// ============================================================================
// Compulsion Dice Service Contracts
// ============================================================================

export const Compulsion = {
  Hunger: "Hunger",
  Dominance: "Dominance",
  Harm: "Harm",
  Paranoia: "Paranoia",
} as const;
export const CompulsionSchema = z.enum(Compulsion);
export type Compulsion = z.infer<typeof CompulsionSchema>;

export const ClanCompulsion = {
  Judgment: "Judgment",
  Rebellion: "Rebellion",
  FeralImpulses: "Feral Impulses",
  Morbidity: "Morbidity",
  Ruthlessness: "Ruthlessness",
  Delusion: "Delusion",
  Transgression: "Transgression",
  Cryptophilia: "Cryptophilia",
  Tempting: "Tempting Fate",
  Affective: "Affective Empathy",
  Obsession: "Obsession",
  Perfectionism: "Perfectionism",
  Covetousness: "Covetousness",
  Arrogance: "Arrogance",
  Caitiff: "Caitiff",
} as const;
export const ClanCompulsionSchema = z.enum(ClanCompulsion);
export type ClanCompulsion = z.infer<typeof ClanCompulsionSchema>;

export const V5CompulsionDiceSchema = z.object({
  clan: z.string().optional(),
});
export type V5CompulsionDice = z.infer<typeof V5CompulsionDiceSchema>;

export const V5CompulsionResultSchema = z.object({
  die: z.int().min(1).max(10),
  compulsion: z.string(),
  description: z.string(),
  isClanCompulsion: z.boolean(),
});
export type V5CompulsionResult = z.infer<typeof V5CompulsionResultSchema>;

// ============================================================================
// Action Contracts
// ============================================================================

export const V5RollActionInputSchema = z.object({
  userId: z.bigint(),
  characterId: z.int().optional(),
  guildId: z.bigint().optional(),

  pool: z.int().min(0).max(50),
  difficulty: z.int().min(1).max(20).default(1),
  specialty: z.boolean().default(false),

  autoHunger: z.boolean().default(true),
  hungerOverride: z.int().min(0).max(5).optional(),

  bloodSurge: z.boolean().default(false),

  notes: z.string().max(500).optional(),
});
export type V5RollActionInput = z.infer<typeof V5RollActionInputSchema>;

export const V5RollActionResultSchema = z.object({
  roll: V5DiceResultSchema,
  characterId: z.int().optional(),
  characterName: z.string().optional(),
  hungerBefore: z.int().min(0).max(5).optional(),
  hungerAfter: z.int().min(0).max(5).optional(),
  notes: z.string().optional(),
});
export type V5RollActionResult = z.infer<typeof V5RollActionResultSchema>;

export const V5RouseActionInputSchema = z.object({
  userId: z.bigint(),
  characterId: z.int(),
  reroll: z.boolean().default(false),
});
export type V5RouseActionInput = z.infer<typeof V5RouseActionInputSchema>;

export const V5RouseActionResultSchema = z.object({
  check: V5RouseResultSchema,
  characterId: z.int(),
  characterName: z.string(),
  hungerBefore: z.int().min(0).max(5),
  hungerAfter: z.int().min(0).max(5),
});
export type V5RouseActionResult = z.infer<typeof V5RouseActionResultSchema>;
