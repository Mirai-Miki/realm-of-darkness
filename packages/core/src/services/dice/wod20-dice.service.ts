/**
 * World of Darkness 20th Anniversary Dice Service
 *
 * Implements V20/W20/M20/C20 dice mechanics in @realm/core:
 * - Roll d10s, count successes (>= difficulty)
 * - 10s with specialty count as 2 successes
 * - 1s cancel successes (unless cancelOnes is true)
 * - Botch = 0 net successes + at least one 1 rolled
 * - Supports Changeling 20th Nightmare dice tracking
 * - Supports 20th Edition Initiative rolls (1d10 + Dexterity + Wits)
 * - Calculates 20th Edition Health Wound Penalties (Bruised..Incapacitated)
 */
import { RealmError } from "@realm/common";
import { DiceService } from "./base-dice.service";
import type {
  IHealthTracker20th,
  Wod20DiceInput,
  Wod20DiceResult,
  Wod20InitiativeInput,
  Wod20InitiativeResult,
  Wod20WoundPenalty,
} from "@realm/common";

/**
 * Standard 7-level 20th Anniversary Edition wound penalty table.
 */
const WOD20_WOUND_LEVELS: ReadonlyArray<{
  penalty: number;
  label: string;
  description: string;
  incapacitated: boolean;
}> = [
  {
    penalty: 0,
    label: "Unharmed",
    description: "Character is undamaged and suffers no dice pool penalties.",
    incapacitated: false,
  },
  {
    penalty: 0,
    label: "Bruised (0)",
    description:
      "Character is only bruised and suffers no dice pool penalties due to damage.",
    incapacitated: false,
  },
  {
    penalty: -1,
    label: "Hurt (-1)",
    description: "Character is superficially hurt (-1 die to all pools).",
    incapacitated: false,
  },
  {
    penalty: -1,
    label: "Injured (-1)",
    description:
      "Character suffers minor injuries (-1 die to all pools; movement halved).",
    incapacitated: false,
  },
  {
    penalty: -2,
    label: "Wounded (-2)",
    description:
      "Character suffers significant damage (-2 dice to all pools; cannot run).",
    incapacitated: false,
  },
  {
    penalty: -2,
    label: "Mauled (-2)",
    description:
      "Character is badly injured (-2 dice to all pools; can only hobble).",
    incapacitated: false,
  },
  {
    penalty: -5,
    label: "Crippled (-5)",
    description:
      "Character is catastrophically injured (-5 dice to all pools; can only crawl).",
    incapacitated: false,
  },
  {
    penalty: -99,
    label: "Incapacitated",
    description:
      "Character is incapable of movement and is likely unconscious or in torpor.",
    incapacitated: true,
  },
];

/**
 * Calculates the 20th Anniversary Edition wound penalty and health level label
 * from a character's `IHealthTracker20th`.
 *
 * Extra health boxes above 7 (`total - 7`, such as from Huge Size or Fortitude)
 * act as additional `Bruised (0)` levels before penalties begin.
 *
 * @param health - 20th Edition health tracker
 * @returns Wound penalty data (`penalty`, `label`, `description`, `incapacitated`)
 *
 * @example
 * ```typescript
 * const penalty = calculateWoundPenalty20th(character.health);
 * ```
 */
export function calculateWoundPenalty20th(
  health: Pick<
    IHealthTracker20th,
    "total" | "bashing" | "lethal" | "aggravated"
  >
): Wod20WoundPenalty {
  const totalDamage = health.bashing + health.lethal + health.aggravated;
  if (totalDamage <= 0) {
    return WOD20_WOUND_LEVELS[0];
  }

  const extraBruisedLevels = Math.max(0, health.total - 7);
  let effectiveLevel: number;

  if (totalDamage <= 1 + extraBruisedLevels) {
    effectiveLevel = 1;
  } else {
    effectiveLevel = Math.min(7, totalDamage - extraBruisedLevels);
  }

  return WOD20_WOUND_LEVELS[effectiveLevel] ?? WOD20_WOUND_LEVELS[7];
}

/**
 * Core service for World of Darkness 20th Anniversary Edition dice rolls and initiative.
 */
export class Wod20DiceService extends DiceService {
  /**
   * Roll a WoD 20th Anniversary dice pool.
   *
   * @param input - Dice pool configuration
   * @returns Roll result with successes, dice values, and outcome type
   * @throws {RealmError} If nightmareDice exceed total pool
   *
   * @example
   * ```typescript
   * const service = new Wod20DiceService();
   * const result = service.roll({
   *   pool: 6,
   *   difficulty: 6,
   *   specialty: true,
   *   willpower: false,
   *   modifier: 0,
   *   nightmareDice: 0,
   *   cancelOnes: false,
   * });
   * ```
   */
  public roll(input: Wod20DiceInput): Wod20DiceResult {
    let successes = 0;
    let ones = 0;
    let tens = 0;

    const pool = Math.max(1, input.pool);
    const nightmareCount = Math.min(
      pool,
      Math.max(0, input.nightmareDice ?? 0)
    );

    if (input.nightmareDice > input.pool) {
      throw new RealmError(
        `Nightmare dice (${input.nightmareDice}) cannot exceed total pool (${input.pool}).`
      );
    }

    const normalDice = this.generateDice(pool - nightmareCount, 10);
    const nightmareDice = this.generateDice(nightmareCount, 10);

    for (const die of [...normalDice, ...nightmareDice]) {
      if (die === 1) {
        ones++;
      } else if (input.specialty && die === 10) {
        successes++;
        tens++;
      } else if (die >= input.difficulty) {
        successes++;
      }
    }

    if (!input.cancelOnes) {
      const nonTenSuccesses = successes - tens;
      const cancelledNonTens = Math.min(nonTenSuccesses, ones);
      const remainingOnes = ones - cancelledNonTens;
      const cancelledTens = Math.min(tens, remainingOnes);

      successes -= cancelledNonTens + cancelledTens;
      tens -= cancelledTens;
    }

    if (input.specialty && tens > 0) {
      successes += tens;
    }

    if (input.willpower) {
      successes++;
    }
    successes += input.modifier ?? 0;

    // A botch occurs when NO successes were rolled before 1-cancellation (or net <= 0 with 0 raw passes) and at least one 1 was rolled
    const rawSuccesses = [...normalDice, ...nightmareDice].filter(
      (d) => d >= input.difficulty
    ).length;
    const botch =
      rawSuccesses === 0 &&
      !input.willpower &&
      (input.modifier ?? 0) <= 0 &&
      ones > 0 &&
      !input.cancelOnes;

    const finalSuccesses = Math.max(0, successes);

    let resultType: "botch" | "failure" | "success";
    if (botch) {
      resultType = "botch";
    } else if (finalSuccesses <= 0) {
      resultType = "failure";
    } else {
      resultType = "success";
    }

    return {
      dice: normalDice,
      nightmareDice,
      successes: finalSuccesses,
      resultType,
    };
  }

  /**
   * Roll 20th Anniversary Edition Initiative (`1d10 + Dexterity + Wits + modifier`).
   *
   * @param input - Dexterity + Wits rating and optional extra modifier
   * @returns Wod20InitiativeResult
   *
   * @example
   * ```typescript
   * const init = service.rollInitiative({ dexPlusWits: 6, modifier: 0 });
   * ```
   */
  public rollInitiative(input: Wod20InitiativeInput): Wod20InitiativeResult {
    const [die] = this.generateDice(1, 10);
    const roll = die ?? 1;
    const modifier = input.modifier ?? 0;
    const total = roll + input.dexPlusWits + modifier;

    return {
      roll,
      dexPlusWits: input.dexPlusWits,
      modifier,
      total,
    };
  }
}
