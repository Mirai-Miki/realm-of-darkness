/**
 * Dice Services
 *
 * Exports all dice rolling services for World of Darkness game systems.
 *
 * @module services/dice
 */

// Base abstract service
export { DiceService } from "./base-dice.service";

// System-specific services & helpers
export {
  Wod20DiceService,
  calculateWoundPenalty20th,
} from "./wod20-dice.service";
export {
  V5DiceService,
  getBloodSurgeDice,
  getMendAmount,
} from "./v5-dice.service";
export { W5DiceService } from "./w5-dice.service";
export { H5DiceService } from "./h5-dice.service";
export { CodDiceService } from "./cod-dice.service";

// Unified & Special Tabletop Roll Services
export {
  UnifiedRollService,
  type UnifiedRollInput,
  type UnifiedRollResult,
  type UnifiedRerollInput,
  type UnifiedRerollResult,
} from "./unified-roll.service";
export {
  SpecialRollService,
  type SpecialRollOutcome,
} from "./special-roll.service";
