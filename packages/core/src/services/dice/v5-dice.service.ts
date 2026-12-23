/**
 * Vampire: The Masquerade 5th Edition Dice Service
 *
 * Implements V5 dice mechanics and special rolls in @realm/core:
 * - Standard rolls with normal (black) and hunger (red) dice + Blood Surge
 * - Willpower rerolls (auto or selective)
 * - Rouse checks (single or Oblivion/Discipline reroll)
 * - Remorse checks
 * - Frenzy resistance checks
 * - Wake for the Night sequences
 * - Superficial mending checks
 * - Blood Resonance & Compulsion rolls
 */
import { RealmError, V5DamageType } from "@realm/common";
import { DiceService } from "./base-dice.service";
import type {
  V5CompulsionDice,
  V5CompulsionResult,
  V5Dice,
  V5DiceResult,
  V5FrenzyDice,
  V5HealSuperficialDice,
  V5HealSuperficialResult,
  V5RemorseDice,
  V5RemorseResult,
  V5RerollDice,
  V5ResonanceDice,
  V5ResonanceResult,
  V5RouseDice,
  V5RouseResult,
  V5WakeDice,
  V5WakeResult,
} from "@realm/common";
import {
  evaluateV5Dice,
  getBloodSurgeDice,
  getMendAmount,
} from "./v5-dice.util";
import { rollCompulsion, rollResonance } from "./v5-resonance-compulsion.util";

// Re-export utility functions so consumers importing from v5-dice.service.ts retain 100% compatibility
export { getBloodSurgeDice, getMendAmount };

/**
 * Core service for all Vampire: The Masquerade 5th Edition dice rolls and special checks.
 */
export class V5DiceService extends DiceService {
  /**
   * Roll a Vampire 5th Edition dice pool.
   *
   * @param input - Dice pool configuration with hunger, difficulty, specialty, and optional bloodSurge
   * @returns Roll result with successes, criticals, and outcome type
   * @throws {RealmError} If hunger is negative
   */
  public roll(input: V5Dice): V5DiceResult {
    const surgeBonus =
      input.bloodSurge !== undefined ? getBloodSurgeDice(input.bloodSurge) : 0;
    const rawPool = input.pool + (input.specialty ? 1 : 0) + surgeBonus;
    const pool = Math.max(1, rawPool);
    const requestedHunger = input.hunger ?? 0;

    if (requestedHunger < 0) {
      throw new RealmError("Hunger dice cannot be negative", {
        fields: { hunger: requestedHunger.toString() },
      });
    }

    // In V5, if Hunger exceeds the total pool, Hunger dice replace the entire pool
    const hunger = Math.min(pool, requestedHunger);
    const difficulty = input.difficulty ?? 1;
    const normalDiceCount = pool - hunger;

    const blackDice = this.generateDice(normalDiceCount, 10);
    const redDice = this.generateDice(hunger, 10);

    return evaluateV5Dice({
      pool,
      difficulty,
      blackDice,
      redDice,
      bloodSurge:
        input.bloodSurge !== undefined
          ? { diceAdded: surgeBonus, bloodPotency: input.bloodSurge }
          : undefined,
      allowReroll: true,
    });
  }

  /**
   * Reroll normal (black) dice using Willpower or Hunger dice via special mechanics.
   *
   * @param input - Indices of normal dice to reroll and the original roll result
   * @returns Updated V5DiceResult with rerollHistory populated and canReroll set to false
   * @throws {RealmError} If any die index is out of bounds
   */
  public reroll(input: V5RerollDice): V5DiceResult {
    const { originalRoll, diceIndices = [], hungerDiceIndices = [] } = input;
    const nextBlackDice = [...originalRoll.blackDice];
    const nextRedDice = [...originalRoll.redDice];
    const rerollHistory = [...originalRoll.rerollHistory];

    for (const index of diceIndices) {
      if (index < 0 || index >= nextBlackDice.length) {
        throw new RealmError("Reroll die index out of bounds", {
          fields: {
            index: index.toString(),
            blackDiceCount: nextBlackDice.length.toString(),
          },
        });
      }
      const oldVal = nextBlackDice[index] ?? 1;
      const [newVal] = this.generateDice(1, 10);
      const safeNewVal = newVal ?? 1;
      nextBlackDice[index] = safeNewVal;
      rerollHistory.push(`${oldVal}>${safeNewVal}`);
    }

    for (const index of hungerDiceIndices) {
      if (index < 0 || index >= nextRedDice.length) {
        throw new RealmError("Reroll Hunger die index out of bounds", {
          fields: {
            index: index.toString(),
            redDiceCount: nextRedDice.length.toString(),
          },
        });
      }
      const oldVal = nextRedDice[index] ?? 1;
      const [newVal] = this.generateDice(1, 10);
      const safeNewVal = newVal ?? 1;
      nextRedDice[index] = safeNewVal;
      rerollHistory.push(`H:${oldVal}>${safeNewVal}`);
    }

    return evaluateV5Dice({
      pool: originalRoll.pool,
      difficulty: originalRoll.difficulty,
      blackDice: nextBlackDice,
      redDice: nextRedDice,
      rerollHistory,
      bloodSurge: originalRoll.bloodSurge,
      allowReroll: false,
    });
  }

  /**
   * Perform a V5 Rouse Check (1d10 vs Difficulty 6, with optional Discipline reroll).
   *
   * @param input - Optional reroll flag
   * @returns V5RouseResult with die values, pass status, and hungerGained (0 or 1)
   */
  public rouseCheck(input: Partial<V5RouseDice> = {}): V5RouseResult {
    const [firstDie] = this.generateDice(1, 10);
    const die = firstDie ?? 1;
    let rerollDie: number | undefined;

    if (input.reroll && die < 6) {
      const [secondDie] = this.generateDice(1, 10);
      rerollDie = secondDie ?? 1;
    }

    const effectiveDie =
      rerollDie !== undefined ? Math.max(die, rerollDie) : die;
    const passed = effectiveDie >= 6;

    return {
      die,
      rerollDie,
      passed,
      hungerGained: passed ? 0 : 1,
    };
  }

  /**
   * Perform a V5 Remorse Check at the end of a session when a character has Stains.
   *
   * Pool is `Math.max(1, 10 - humanity - stains)`.
   * Any success (>= 6) clears all Stains and preserves Humanity.
   * Zero successes reduces Humanity by 1 and clears all Stains.
   *
   * @param input - Current Humanity and Stains
   * @returns V5RemorseResult detailing rolled dice and updated Humanity/Stains
   */
  public remorseCheck(input: V5RemorseDice): V5RemorseResult {
    const emptyBoxes = 10 - input.humanity - input.stains;
    const pool = Math.max(1, emptyBoxes);
    const dice = this.generateDice(pool, 10);
    const successes = dice.filter((d) => d >= 6).length;
    const passed = successes >= 1;

    return {
      pool,
      dice,
      successes,
      passed,
      stainsRemoved: input.stains,
      humanityLost: passed ? 0 : 1,
      newHumanity: passed ? input.humanity : Math.max(0, input.humanity - 1),
      newStains: 0,
    };
  }

  /**
   * Perform a V5 Frenzy Resistance check.
   *
   * Dice pool is `Math.max(1, Math.floor(humanity / 3) + undamagedWillpower + modifier)`.
   * Frenzy checks never include Hunger dice.
   *
   * @param input - Humanity, undamaged Willpower, modifier, and difficulty
   * @returns Standard V5DiceResult (with 0 Hunger dice)
   */
  public frenzyCheck(input: V5FrenzyDice): V5DiceResult {
    const basePool =
      Math.floor(input.humanity / 3) +
      input.undamagedWillpower +
      (input.modifier ?? 0);
    const pool = Math.max(1, basePool);

    return this.roll({
      pool,
      hunger: 0,
      difficulty: input.difficulty ?? 2,
      specialty: false,
    });
  }

  /**
   * Perform a V5 Wake for the Night sequence (nightly Rouse check + optional Aggravated healing,
   * Blush of Life, and Willpower recovery).
   *
   * @param input - Wake configuration and character stats
   * @returns Complete V5WakeResult
   */
  public wakeCheck(input: V5WakeDice): V5WakeResult {
    const hungerBefore = input.currentHunger;
    let runningHunger = hungerBefore;
    let inTorpor = false;

    const wakeRouse = this.rouseCheck({ reroll: false });
    if (!wakeRouse.passed) {
      if (runningHunger >= 5) {
        inTorpor = true;
      } else {
        runningHunger = Math.min(5, runningHunger + 1);
      }
    }

    const healAggChecks: V5RouseResult[] = [];
    let healAggSkipped = false;
    let aggravatedHealed = 0;

    if (input.healAgg) {
      if (inTorpor || runningHunger >= 5) {
        healAggSkipped = true;
      } else {
        for (let i = 0; i < 3; i++) {
          const check = this.rouseCheck({ reroll: false });
          healAggChecks.push(check);
          if (!check.passed) {
            if (runningHunger >= 5) {
              inTorpor = true;
            } else {
              runningHunger = Math.min(5, runningHunger + 1);
            }
          }
        }
        aggravatedHealed = 1;
      }
    }

    let blushOfLifeCheck: V5RouseResult | undefined;
    let blushOfLifeSkipped = false;

    if (input.blushOfLife) {
      if (inTorpor || runningHunger >= 5) {
        blushOfLifeSkipped = true;
      } else {
        blushOfLifeCheck = this.rouseCheck({ reroll: input.humanity >= 8 });
        if (!blushOfLifeCheck.passed) {
          runningHunger = Math.min(5, runningHunger + 1);
        }
      }
    }

    const willpowerHealed = input.healWillpower
      ? Math.max(input.resolve, input.composure)
      : 0;

    return {
      wakeRouse,
      healAggChecks,
      healAggSkipped,
      aggravatedHealed,
      blushOfLifeCheck,
      blushOfLifeSkipped,
      willpowerHealed,
      hungerBefore,
      hungerAfter: runningHunger,
      hungerGained: Math.max(0, runningHunger - hungerBefore),
      inTorpor,
    };
  }

  /**
   * Perform a V5 Superficial Damage Mend roll.
   *
   * @param input - Damage type, Blood Potency, and current Hunger
   * @returns V5HealSuperficialResult
   */
  public healSuperficialCheck(
    input: V5HealSuperficialDice
  ): V5HealSuperficialResult {
    const hungerBefore = input.currentHunger;

    if (input.damageType === V5DamageType.Health) {
      if (hungerBefore >= 5) {
        return {
          damageType: input.damageType,
          skippedAtMaxHunger: true,
          healAmount: 0,
          hungerBefore,
          hungerAfter: hungerBefore,
        };
      }

      const rouseCheck = this.rouseCheck({ reroll: false });
      const hungerAfter = rouseCheck.passed
        ? hungerBefore
        : Math.min(5, hungerBefore + 1);

      return {
        damageType: input.damageType,
        skippedAtMaxHunger: false,
        rouseCheck,
        healAmount: getMendAmount(input.bloodPotency),
        hungerBefore,
        hungerAfter,
      };
    }

    return {
      damageType: input.damageType,
      skippedAtMaxHunger: false,
      healAmount: 1,
      hungerBefore,
      hungerAfter: hungerBefore,
    };
  }

  /**
   * Roll V5 Blood Resonance and Temperament per V5 Corebook p.226-228.
   *
   * @param input - Optional fixed resonance/temperament or minimum temperament flag
   * @returns V5ResonanceResult with resonance, temperament, disciplines, and emotions
   */
  public resonanceRoll(
    input: Partial<V5ResonanceDice> = {}
  ): V5ResonanceResult {
    return rollResonance((amt = 1) => this.generateDice(amt, 10), input);
  }

  /**
   * Roll a V5 Compulsion (1d10 table per V5 Corebook p.208).
   *
   * @param input - Optional clan identifier for Clan Compulsion on a 10
   * @returns V5CompulsionResult with compulsion name and rulebook description
   */
  public compulsionRoll(
    input: Partial<V5CompulsionDice> = {}
  ): V5CompulsionResult {
    return rollCompulsion((amt = 1) => this.generateDice(amt, 10), input);
  }
}
