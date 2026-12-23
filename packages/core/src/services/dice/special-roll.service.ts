import type { CharacterData, WerewolfForm } from "@realm/common";
import { V5DiceService } from "./v5-dice.service";
import { W5DiceService } from "./w5-dice.service";
import {
  handleV5BloodSurge,
  handleV5BlushCheck,
  handleV5FrenzyCheck,
  handleV5MendSuperficial,
  handleV5RemorseCheck,
  handleV5ResonanceCheck,
  handleV5RouseCheck,
  handleV5WakeRoll,
} from "./special-roll-v5.handler";
import {
  handleHunterDespair,
  handleHunterOverreach,
  handleW5RageCheck,
  handleWerewolfCrinos,
  handleWerewolfShift,
} from "./special-roll-w5-h5.handler";

/**
 * Standard outcome contract returned by tabletop special rolls.
 */
export interface SpecialRollOutcome {
  /** Identifier of the special roll */
  rollType: string;
  /** Dice face values rolled during the check */
  dice: number[];
  /** Secondary or hunger dice rolled (if applicable) */
  secondaryDice: number[];
  /** Whether the check succeeded or satisfied condition */
  passed: boolean;
  /** Total successes if this check rolled successes */
  successes: number;
  /** Primary outcome summary text */
  summary: string;
  /** Updated character entity data if a character was mutated */
  updatedCharacter?: CharacterData;
  /** Updated secondary/hunger value */
  updatedSecondaryValue?: number;
  /** Target accent color for Discord embed or UI card (RGB hex number) */
  accentColor: number;
  /** Detailed raw check payload for debugging or extended display */
  rawDetails?: unknown;
}

/**
 * Domain service providing tabletop special checks and character status mutations.
 *
 * Implements tabletop rules for Rouse checks, Remorse, Frenzy, Blood Surge,
 * Waking, Werewolf Rage/Crinos, Hunter Despair/Overreach, and Resonance.
 * Completely decoupled from Discord UI so that both Discord and Web/API layers share identical logic.
 */
export class SpecialRollService {
  private readonly v5Dice: V5DiceService;
  private readonly w5Dice: W5DiceService;

  /**
   * Initializes the special roll service with dice services.
   *
   * @param v5Dice - Optional injected V5 dice service
   * @param w5Dice - Optional injected W5 dice service
   */
  constructor(v5Dice?: V5DiceService, w5Dice?: W5DiceService) {
    this.v5Dice = v5Dice ?? new V5DiceService();
    this.w5Dice = w5Dice ?? new W5DiceService();
  }

  /**
   * Executes a V5 Rouse Check (1d10, or with discipline reroll).
   */
  public executeRouseCheck(params: {
    character?: CharacterData;
    currentHunger?: number;
    reroll?: boolean;
  }): SpecialRollOutcome {
    return handleV5RouseCheck(this.v5Dice, params);
  }

  /**
   * Executes a V5 Mend Superficial Health roll and spends Rouse checks.
   */
  public executeMendSuperficial(params: {
    character?: CharacterData;
    bloodPotency?: number;
    currentHunger?: number;
  }): SpecialRollOutcome {
    return handleV5MendSuperficial(this.v5Dice, params);
  }

  /**
   * Executes a V5 Remorse Check to clear stains or reduce Humanity.
   */
  public executeRemorseCheck(params: {
    character?: CharacterData;
    humanity?: number;
    stains?: number;
  }): SpecialRollOutcome {
    return handleV5RemorseCheck(this.v5Dice, params);
  }

  /**
   * Executes a Frenzy Resistance check.
   */
  public executeFrenzyCheck(params: {
    character?: CharacterData;
    difficulty?: number;
    modifier?: number;
    humanity?: number;
    willpower?: number;
  }): SpecialRollOutcome {
    return handleV5FrenzyCheck(this.v5Dice, params);
  }

  /**
   * Executes Blood Surge activation: calculates bonus dice and performs a Rouse check.
   */
  public executeBloodSurge(params: {
    character?: CharacterData;
    bloodPotency?: number;
    currentHunger?: number;
  }): SpecialRollOutcome {
    return handleV5BloodSurge(this.v5Dice, params);
  }

  /**
   * Executes Wake for the Night sequence for a Vampire.
   */
  public executeWakeRoll(params: {
    character?: CharacterData;
    options?: {
      healAgg?: boolean;
      blushOfLife?: boolean;
      healWillpower?: boolean;
    };
  }): SpecialRollOutcome {
    return handleV5WakeRoll(this.v5Dice, params);
  }

  /**
   * Executes Blush of Life Rouse check.
   */
  public executeBlushCheck(params: {
    character?: CharacterData;
    currentHunger?: number;
  }): SpecialRollOutcome {
    return handleV5BlushCheck(this.v5Dice, params);
  }

  /**
   * Executes Blood Resonance and Temperament roll.
   */
  public executeResonanceCheck(
    params: {
      minTemperament?: boolean;
    } = {}
  ): SpecialRollOutcome {
    return handleV5ResonanceCheck(this.v5Dice, params);
  }

  /**
   * Rolls Blood Resonance and returns compact resonance result.
   */
  public executeResonance(params: { minTemperament?: boolean } = {}): {
    die: number;
    resonance: string;
    description: string;
  } {
    const outcome = this.executeResonanceCheck(params);
    const details = outcome.rawDetails as
      | {
          resonanceDie?: number;
          resonance: string;
          disciplines: string;
          emotions: string;
        }
      | undefined;
    return {
      die: details?.resonanceDie ?? outcome.dice[0] ?? 1,
      resonance: details?.resonance ?? "phlegmatic",
      description: outcome.summary,
    };
  }

  /**
   * Executes Werewolf 5th Edition Rage check (1d10, fail on 1-5 lose Rage).
   */
  public executeRageCheck(params: {
    character?: CharacterData;
    currentRage?: number;
  }): SpecialRollOutcome {
    return handleW5RageCheck(this.w5Dice, params);
  }

  /**
   * Alias for executeRageCheck for Werewolf 5th Edition.
   */
  public executeWerewolfRage(params: {
    character?: CharacterData;
    currentRage?: number;
  }): SpecialRollOutcome {
    return this.executeRageCheck(params);
  }

  /**
   * Executes Werewolf Crinos form transformation.
   */
  public executeWerewolfCrinos(params: {
    character?: CharacterData;
  }): SpecialRollOutcome {
    return handleWerewolfCrinos(this.w5Dice, params);
  }

  /**
   * Executes Werewolf form shifting.
   */
  public executeWerewolfShift(params: {
    character?: CharacterData;
    targetForm: WerewolfForm;
  }): SpecialRollOutcome {
    return handleWerewolfShift(params);
  }

  /**
   * Executes Hunter 5th Edition Overreach resolution (+1 Danger).
   */
  public executeHunterOverreach(params: {
    character?: CharacterData;
  }): SpecialRollOutcome {
    return handleHunterOverreach(params);
  }

  /**
   * Executes Hunter 5th Edition Despair recovery.
   */
  public executeHunterDespair(params: {
    character?: CharacterData;
  }): SpecialRollOutcome {
    return handleHunterDespair(params);
  }
}
