import type { V5DiceResult, V5DiceResultType } from "@realm/common";

/**
 * Blood Surge dice added by Blood Potency rating (0..10) per V5 Corebook p.216.
 *
 * @param bloodPotency - Vampire's Blood Potency rating (0-10)
 * @returns Number of dice added by a Blood Surge (1-6)
 *
 * @example
 * ```typescript
 * const surgeDice = getBloodSurgeDice(2); // Returns 2
 * ```
 */
export function getBloodSurgeDice(bloodPotency: number): number {
  const clamped = Math.max(0, Math.min(10, Math.floor(bloodPotency)));
  const table = [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6] as const;
  return table[clamped] ?? 1;
}

/**
 * Superficial health damage mended per Rouse Check by Blood Potency rating (0..10) per V5 Corebook p.216.
 *
 * @param bloodPotency - Vampire's Blood Potency rating (0-10)
 * @returns Superficial health boxes healed per Rouse Check (1-3)
 *
 * @example
 * ```typescript
 * const mend = getMendAmount(3); // Returns 2
 * ```
 */
export function getMendAmount(bloodPotency: number): number {
  const clamped = Math.max(0, Math.min(10, Math.floor(bloodPotency)));
  const table = [1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3] as const;
  return table[clamped] ?? 1;
}

/**
 * Parameters for evaluating V5 dice roll results.
 */
export interface EvaluateV5DiceParams {
  /** Total dice pool */
  pool: number;
  /** Difficulty rating */
  difficulty: number;
  /** Normal black dice */
  blackDice: number[];
  /** Red hunger dice */
  redDice: number[];
  /** Optional reroll history */
  rerollHistory?: string[];
  /** Blood surge bonus data */
  bloodSurge?: { diceAdded: number; bloodPotency: number };
  /** Whether willpower reroll is eligible */
  allowReroll: boolean;
}

/**
 * Evaluates V5 dice arrays (black normal dice + red hunger dice) against a difficulty
 * to produce a complete `V5DiceResult`.
 *
 * @param params - Dice arrays and pool configuration
 * @returns Complete V5 dice result with outcome classification
 */
export function evaluateV5Dice(params: EvaluateV5DiceParams): V5DiceResult {
  const {
    pool,
    difficulty,
    blackDice,
    redDice,
    rerollHistory = [],
    bloodSurge,
    allowReroll,
  } = params;

  let successes = 0;
  let normalCriticals = 0;
  let hungerCriticals = 0;
  let hungerOnes = 0;

  for (const die of blackDice) {
    if (die >= 6) successes++;
    if (die === 10) normalCriticals++;
  }

  for (const die of redDice) {
    if (die >= 6) successes++;
    if (die === 10) hungerCriticals++;
    if (die === 1) hungerOnes++;
  }

  const totalCriticals = normalCriticals + hungerCriticals;
  const criticalPairs = Math.floor(totalCriticals / 2);

  // Each pair of 10s adds 2 extra successes (4 total for the pair)
  successes += criticalPairs * 2;

  const isFailed = successes < difficulty || successes === 0;
  const messyCritical = !isFailed && criticalPairs > 0 && hungerCriticals > 0;
  const bestialFailure = isFailed && hungerOnes > 0;
  const totalFailure = successes === 0 && hungerOnes === 0;
  const critical = !isFailed && criticalPairs > 0 && !messyCritical;

  let resultType: V5DiceResultType;
  if (bestialFailure) {
    resultType = "bestialFailure";
  } else if (totalFailure) {
    resultType = "totalFailure";
  } else if (isFailed) {
    resultType = "failure";
  } else if (messyCritical) {
    resultType = "messyCritical";
  } else if (critical) {
    resultType = "critical";
  } else {
    resultType = "success";
  }

  const margin = successes - difficulty;

  const failedDiceIndices: number[] = [];
  blackDice.forEach((die, index) => {
    if (die < 6) failedDiceIndices.push(index);
  });
  const canReroll = allowReroll && blackDice.length > 0;

  return {
    pool,
    normalDice: blackDice.length,
    hungerDice: redDice.length,
    difficulty,
    blackDice,
    redDice,
    rerollHistory,
    successes,
    criticalPairs,
    margin,
    messyCritical,
    bestialFailure,
    totalFailure,
    resultType,
    bloodSurge,
    canReroll,
    failedDiceIndices,
  };
}
