/**
 * Hunter: The Reckoning 5th Edition Dice Service
 *
 * Implements H5 dice mechanics in @realm/core:
 * - Roll d10s with normal (black) and Desperation (orange/purple) dice
 * - Successes on 6+ (including 10s), pairs of 10s = +2 bonus successes (4 total)
 * - Rolling a 1 on any Desperation die:
 *   - If roll failed: triggers immediate Despair
 *   - If roll succeeded: triggers "Choose Your Fate" (player chooses Overreach or Despair)
 * - Supports Willpower rerolls on normal dice
 */
import { H5Choice, H5ResultType, RealmError } from "@realm/common";
import { DiceService } from "./base-dice.service";
import type {
  H5Choice as H5ChoiceType,
  H5Dice,
  H5DiceResult,
  H5RerollDice,
  H5ResultType as H5ResultTypeUnion,
} from "@realm/common";

/**
 * Evaluates H5 normal and Desperation dice arrays to produce a complete `H5DiceResult`.
 */
function evaluateH5Dice(params: {
  pool: number;
  difficulty: number;
  blackDice: number[];
  purpleDice: number[];
  rerollHistory?: string[];
  allowReroll: boolean;
}): H5DiceResult {
  const {
    pool,
    difficulty,
    blackDice,
    purpleDice,
    rerollHistory = [],
    allowReroll,
  } = params;

  let successes = 0;
  let normalCriticals = 0;
  let desperationCriticals = 0;
  let desperationOnes = 0;

  for (const die of blackDice) {
    if (die >= 6) successes++;
    if (die === 10) normalCriticals++;
  }

  for (const die of purpleDice) {
    if (die >= 6) successes++;
    if (die === 10) desperationCriticals++;
    if (die === 1) desperationOnes++;
  }

  const totalCriticals = normalCriticals + desperationCriticals;
  const criticalPairs = Math.floor(totalCriticals / 2);
  successes += criticalPairs * 2;

  const isFailed = successes < difficulty || successes === 0;
  const despair = isFailed && desperationOnes > 0;
  const chooseYourFate = !isFailed && desperationOnes > 0;
  const overreach =
    !isFailed &&
    !chooseYourFate &&
    criticalPairs > 0 &&
    desperationCriticals > 0;
  const totalFailure = successes === 0 && desperationOnes === 0;
  const critical =
    !isFailed && !chooseYourFate && criticalPairs > 0 && !overreach;

  let resultType: H5ResultTypeUnion;
  if (despair) {
    resultType = H5ResultType.Despair;
  } else if (totalFailure) {
    resultType = H5ResultType.TotalFailure;
  } else if (isFailed) {
    resultType = H5ResultType.Failure;
  } else if (chooseYourFate) {
    resultType = H5ResultType.ChooseYourFate;
  } else if (overreach) {
    resultType = H5ResultType.CriticalOverreach;
  } else if (critical) {
    resultType = H5ResultType.Critical;
  } else {
    resultType = H5ResultType.Success;
  }

  const margin = successes - difficulty;

  const failedDiceIndices: number[] = [];
  blackDice.forEach((die, idx) => {
    if (die < 6) failedDiceIndices.push(idx);
  });
  const canReroll = allowReroll && blackDice.length > 0;

  return {
    pool,
    normalDice: blackDice.length,
    desperationDice: purpleDice.length,
    difficulty,
    blackDice,
    purpleDice,
    rerollHistory,
    successes,
    criticalPairs,
    margin,
    overreach,
    despair,
    totalFailure,
    resultType,
    canReroll,
    failedDiceIndices,
  };
}

/**
 * Core service for Hunter: The Reckoning 5th Edition dice rolls, rerolls, and Overreach/Despair choices.
 */
export class H5DiceService extends DiceService {
  /**
   * Roll a Hunter 5th Edition dice pool.
   *
   * Note: In H5, Desperation dice are *added* to the base dice pool when the Hunter
   * pursues their drive (or included in the total pool). Here `pool` is the normal pool
   * and `desperation` dice are rolled alongside it.
   *
   * @param input - Dice pool configuration with desperation dice
   * @returns H5DiceResult
   * @throws {RealmError} If desperation is negative
   *
   * @example
   * ```typescript
   * const service = new H5DiceService();
   * const result = service.roll({ pool: 5, desperation: 2, difficulty: 3, specialty: false });
   * ```
   */
  public roll(input: H5Dice): H5DiceResult {
    const normalDiceCount = Math.max(0, input.pool + (input.specialty ? 1 : 0));
    const desperation = input.desperation ?? 0;

    if (desperation < 0) {
      throw new RealmError("Desperation dice cannot be negative", {
        fields: { desperation: desperation.toString() },
      });
    }

    const totalPool = Math.max(1, normalDiceCount + desperation);
    const difficulty = input.difficulty ?? 1;

    const blackDice = this.generateDice(totalPool - desperation, 10);
    const purpleDice = this.generateDice(desperation, 10);

    return evaluateH5Dice({
      pool: totalPool,
      difficulty,
      blackDice,
      purpleDice,
      allowReroll: true,
    });
  }

  /**
   * Reroll selected normal (black) dice using Willpower.
   *
   * @param input - Indices of normal dice to reroll and original roll result
   * @returns Updated H5DiceResult
   * @throws {RealmError} If any index is out of bounds
   *
   * @example
   * ```typescript
   * const rerolled = service.reroll({ diceIndices: [0, 1], originalRoll });
   * ```
   */
  public reroll(input: H5RerollDice): H5DiceResult {
    const { originalRoll, diceIndices } = input;
    const nextBlackDice = [...originalRoll.blackDice];
    const rerollHistory = [...originalRoll.rerollHistory];

    for (const index of diceIndices) {
      if (index < 0 || index >= nextBlackDice.length) {
        throw new RealmError("Reroll die index out of bounds", {
          fields: { index: index.toString() },
        });
      }
      const oldVal = nextBlackDice[index] ?? 1;
      const [newVal] = this.generateDice(1, 10);
      const safeNewVal = newVal ?? 1;
      nextBlackDice[index] = safeNewVal;
      rerollHistory.push(`${oldVal}>${safeNewVal}`);
    }

    return evaluateH5Dice({
      pool: originalRoll.pool,
      difficulty: originalRoll.difficulty,
      blackDice: nextBlackDice,
      purpleDice: [...originalRoll.purpleDice],
      rerollHistory,
      allowReroll: false,
    });
  }

  /**
   * Resolves a Hunter's "Choose Your Fate" decision (Overreach vs Despair) when a 1
   * was rolled on a Desperation die during a successful roll.
   *
   * @param originalRoll - Roll result in `chooseYourFate` state
   * @param choice - `"overreach"` (succeeds but increases Danger) or `"despair"` (fails and enters Despair)
   * @returns Updated H5DiceResult reflecting the chosen fate
   *
   * @example
   * ```typescript
   * const resolved = service.resolveChoice(result, H5Choice.Overreach);
   * ```
   */
  public resolveChoice(
    originalRoll: H5DiceResult,
    choice: H5ChoiceType
  ): H5DiceResult {
    if (choice === H5Choice.Overreach) {
      return {
        ...originalRoll,
        overreach: true,
        despair: false,
        resultType:
          originalRoll.criticalPairs > 0
            ? H5ResultType.CriticalOverreach
            : H5ResultType.Overreach,
        canReroll: false,
      };
    }

    return {
      ...originalRoll,
      overreach: false,
      despair: true,
      successes: 0,
      margin: -originalRoll.difficulty,
      resultType: H5ResultType.Despair,
      canReroll: false,
    };
  }
}
