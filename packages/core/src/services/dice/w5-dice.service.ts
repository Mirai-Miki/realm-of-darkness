/**
 * Werewolf: The Apocalypse 5th Edition Dice Service
 *
 * Implements W5 dice mechanics in @realm/core:
 * - Roll d10s with normal (black) and rage (red) dice + Rite participant bonuses
 * - Successes on 6+ (including 10s), pairs of 10s = +2 bonus successes (4 total)
 * - Rage dice showing 1 or 2 are Brutal results; 2+ Brutal results trigger a Brutal Outcome
 * - Supports Brutal Gain (+4 successes) when a Brutal Outcome occurs
 * - Supports Willpower rerolls for normal dice and non-brutal failed Rage dice (3..5)
 * - Single and Double Rage checks
 */
import { RealmError } from "@realm/common";
import { DiceService } from "./base-dice.service";
import type {
  W5DoubleRageCheckDice,
  W5DoubleRageCheckResult,
  W5RageCheckDice,
  W5RageCheckResult,
  W5RerollDice,
  W5ResultType,
  W5StandardDice,
  W5StandardResult,
} from "@realm/common";

/**
 * Evaluates W5 normal and Rage dice arrays to produce a complete `W5StandardResult`.
 */
function evaluateW5Dice(params: {
  pool: number;
  difficulty: number;
  blackDice: number[];
  redDice: number[];
  rerollHistory?: string[];
  brutalGainApplied?: boolean;
  allowReroll: boolean;
}): W5StandardResult {
  const {
    pool,
    difficulty,
    blackDice,
    redDice,
    rerollHistory = [],
    brutalGainApplied = false,
    allowReroll,
  } = params;

  let successes = 0;
  let normalCriticals = 0;
  let rageCriticals = 0;
  let brutalCount = 0;

  for (const die of blackDice) {
    if (die >= 6) successes++;
    if (die === 10) normalCriticals++;
  }

  for (const die of redDice) {
    if (die >= 6) successes++;
    if (die === 10) rageCriticals++;
    if (die <= 2) brutalCount++;
  }

  const totalCriticals = normalCriticals + rageCriticals;
  const criticalPairs = Math.floor(totalCriticals / 2);
  successes += criticalPairs * 2;

  if (brutalGainApplied) {
    successes += 4;
  }

  // In W5, rolling 2 or more Brutal results (1 or 2 on Rage dice) triggers a Brutal Outcome
  const brutalOutcome = brutalCount >= 2;
  const isFailed = successes < difficulty || successes === 0;
  const rageCritical = !isFailed && criticalPairs > 0 && rageCriticals > 0;
  const totalFailure = successes === 0 && !brutalOutcome;
  const critical = !isFailed && criticalPairs > 0 && !rageCritical;

  let resultType: W5ResultType;
  if (brutalOutcome && !brutalGainApplied) {
    resultType = "brutalFailure";
  } else if (totalFailure) {
    resultType = "totalFailure";
  } else if (isFailed) {
    resultType = "failure";
  } else if (rageCritical) {
    resultType = "rageCritical";
  } else if (critical) {
    resultType = "critical";
  } else {
    resultType = "success";
  }

  const margin = successes - difficulty;

  const failedDiceIndices: number[] = [];
  blackDice.forEach((die, idx) => {
    if (die < 6) failedDiceIndices.push(idx);
  });

  // Rage dice showing 3, 4, or 5 can be rerolled (1 and 2 are Brutal and cannot be rerolled)
  const failedRageDiceIndices: number[] = [];
  redDice.forEach((die, idx) => {
    if (die >= 3 && die <= 5) failedRageDiceIndices.push(idx);
  });

  const canReroll =
    allowReroll && (blackDice.length > 0 || failedRageDiceIndices.length > 0);
  const canRerollRage = allowReroll && failedRageDiceIndices.length > 0;

  return {
    pool,
    normalDice: blackDice.length,
    rageDice: redDice.length,
    difficulty,
    blackDice,
    redDice,
    rerollHistory,
    successes,
    criticalPairs,
    margin,
    rageCritical,
    brutalOutcome,
    brutalCount,
    brutalGainApplied,
    totalFailure,
    resultType,
    canReroll,
    canRerollRage,
    failedDiceIndices,
    failedRageDiceIndices,
  };
}

/**
 * Core service for Werewolf: The Apocalypse 5th Edition dice rolls and Rage checks.
 */
export class W5DiceService extends DiceService {
  /**
   * Roll a Werewolf 5th Edition dice pool (including optional Rite participant bonuses).
   *
   * @param input - Dice pool configuration with rage dice and difficulty
   * @returns W5StandardResult
   * @throws {RealmError} If rage is negative
   *
   * @example
   * ```typescript
   * const service = new W5DiceService();
   * const result = service.roll({ pool: 7, rage: 3, difficulty: 2, specialty: false });
   * ```
   */
  public roll(input: W5StandardDice): W5StandardResult {
    const trained = input.trainedParticipants ?? 0;
    const untrained = input.untrainedParticipants ?? 0;
    const participantPoolBonus = trained * 2 + untrained;
    const participantRageBonus = trained + untrained;

    const rawPool =
      input.pool + (input.specialty ? 1 : 0) + participantPoolBonus;
    const pool = Math.max(1, rawPool);
    const requestedRage = (input.rage ?? 0) + participantRageBonus;

    if (requestedRage < 0) {
      throw new RealmError("Rage dice cannot be negative", {
        fields: { rage: requestedRage.toString() },
      });
    }

    const rage = Math.min(pool, requestedRage);
    const difficulty = input.difficulty ?? 1;
    const normalDiceCount = pool - rage;

    const blackDice = this.generateDice(normalDiceCount, 10);
    const redDice = this.generateDice(rage, 10);

    return evaluateW5Dice({
      pool,
      difficulty,
      blackDice,
      redDice,
      allowReroll: true,
    });
  }

  /**
   * Reroll selected normal (black) dice and/or non-brutal Rage dice (`3..5`).
   *
   * @param input - Normal and Rage die indices to reroll and original roll result
   * @returns Updated W5StandardResult
   * @throws {RealmError} If an invalid index or Brutal Rage die (`<=2`) is targeted
   *
   * @example
   * ```typescript
   * const rerolled = service.reroll({ diceIndices: [0], rageDiceIndices: [1], originalRoll });
   * ```
   */
  public reroll(input: W5RerollDice): W5StandardResult {
    const { originalRoll, diceIndices = [], rageDiceIndices = [] } = input;
    const nextBlackDice = [...originalRoll.blackDice];
    const nextRedDice = [...originalRoll.redDice];
    const rerollHistory = [...originalRoll.rerollHistory];

    for (const index of diceIndices) {
      if (index < 0 || index >= nextBlackDice.length) {
        throw new RealmError("Normal die reroll index out of bounds", {
          fields: { index: index.toString() },
        });
      }
      const oldVal = nextBlackDice[index] ?? 1;
      const [newVal] = this.generateDice(1, 10);
      const safeNewVal = newVal ?? 1;
      nextBlackDice[index] = safeNewVal;
      rerollHistory.push(`${oldVal}>${safeNewVal}`);
    }

    for (const index of rageDiceIndices) {
      if (index < 0 || index >= nextRedDice.length) {
        throw new RealmError("Rage die reroll index out of bounds", {
          fields: { index: index.toString() },
        });
      }
      const oldVal = nextRedDice[index] ?? 1;
      if (oldVal <= 2) {
        throw new RealmError(
          "Brutal Rage dice (1 or 2) cannot be rerolled with Willpower",
          {
            fields: { index: index.toString(), value: oldVal.toString() },
          }
        );
      }
      const [newVal] = this.generateDice(1, 10);
      const safeNewVal = newVal ?? 1;
      nextRedDice[index] = safeNewVal;
      rerollHistory.push(`r${oldVal}>${safeNewVal}`);
    }

    return evaluateW5Dice({
      pool: originalRoll.pool,
      difficulty: originalRoll.difficulty,
      blackDice: nextBlackDice,
      redDice: nextRedDice,
      rerollHistory,
      brutalGainApplied: originalRoll.brutalGainApplied,
      allowReroll: false,
    });
  }

  /**
   * Applies the W5 "Brutal Gain (+4 successes)" option when a Brutal Outcome occurs.
   *
   * @param originalRoll - Roll result that triggered a Brutal Outcome
   * @returns Updated W5StandardResult with +4 successes applied
   * @throws {RealmError} If the roll did not have a Brutal Outcome or already applied Brutal Gain
   *
   * @example
   * ```typescript
   * const boosted = service.applyBrutalGain(result);
   * ```
   */
  public applyBrutalGain(originalRoll: W5StandardResult): W5StandardResult {
    if (!originalRoll.brutalOutcome || originalRoll.brutalGainApplied) {
      throw new RealmError(
        "Brutal Gain can only be applied once on a Brutal Outcome"
      );
    }

    return evaluateW5Dice({
      pool: originalRoll.pool,
      difficulty: originalRoll.difficulty,
      blackDice: [...originalRoll.blackDice],
      redDice: [...originalRoll.redDice],
      rerollHistory: [...originalRoll.rerollHistory],
      brutalGainApplied: true,
      allowReroll: originalRoll.canReroll,
    });
  }

  /**
   * Perform a single W5 Rage Check (1d10 vs Difficulty 6; failure reduces Rage by 1).
   *
   * @param input - Optional reroll flag
   * @returns W5RageCheckResult
   *
   * @example
   * ```typescript
   * const check = service.rageCheck({ reroll: false });
   * ```
   */
  public rageCheck(input: Partial<W5RageCheckDice> = {}): W5RageCheckResult {
    const [first] = this.generateDice(1, 10);
    const die = first ?? 1;
    let rerollDie: number | undefined;

    if (input.reroll && die < 6) {
      const [second] = this.generateDice(1, 10);
      rerollDie = second ?? 1;
    }

    const effectiveDie =
      rerollDie !== undefined ? Math.max(die, rerollDie) : die;
    const passed = effectiveDie >= 6;

    return {
      die,
      rerollDie,
      passed,
      rageChanged: passed ? 0 : -1,
    };
  }

  /**
   * Perform a W5 Double Rage Check (2 checks, such as shifting into Crinos war form).
   *
   * @param input - Optional reroll flag
   * @returns W5DoubleRageCheckResult
   *
   * @example
   * ```typescript
   * const doubleCheck = service.doubleRageCheck({ reroll: false });
   * ```
   */
  public doubleRageCheck(
    input: Partial<W5DoubleRageCheckDice> = {}
  ): W5DoubleRageCheckResult {
    const first = this.rageCheck(input);
    const second = this.rageCheck(input);

    return {
      firstDie: first.die,
      secondDie: second.die,
      rerollFirstDie: first.rerollDie,
      rerollSecondDie: second.rerollDie,
      passed: first.passed && second.passed,
      rageChanged: first.rageChanged + second.rageChanged,
    };
  }
}
