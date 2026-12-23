import { DiceRollerType } from "@realm/common";
import type {
  CodDiceResult,
  H5DiceResult,
  V5DiceResult,
  W5StandardResult,
  Wod20DiceResult,
} from "@realm/common";
import { CodDiceService } from "./cod-dice.service";
import { H5DiceService } from "./h5-dice.service";
import { V5DiceService } from "./v5-dice.service";
import { W5DiceService } from "./w5-dice.service";
import { Wod20DiceService } from "./wod20-dice.service";

/**
 * Input parameters for executing a unified tabletop dice roll across any edition.
 */
export interface UnifiedRollInput {
  /** The dice roller game line / engine type */
  rollerType: DiceRollerType;
  /** Effective pool size (number of dice) */
  effectivePool: number;
  /** Secondary dice (Hunger for V5, Rage for W5, Despair for H5, Nightmare for WoD20) */
  secondaryDice: number;
  /** Target difficulty / target number */
  difficulty: number;
  /** Whether specialty applies (+1 die or 10s double depending on system) */
  specialty?: boolean;
  /** Whether rote action applies (reroll all failed dice once) */
  roteAction?: boolean;
  /** Exploding 10s/9s/8s threshold for Chronicles of Darkness */
  explodeThreshold?: number;
  /** Trained participants count for Hunter 5th Teamwork */
  trainedParticipants?: number;
  /** Die sides for ad-hoc / general dice rolls (default: 20) */
  generalSides?: number;
}

/**
 * Standardized outcome of a tabletop dice roll across all supported game lines.
 */
export interface UnifiedRollResult {
  /** The roller type executed */
  rollerType: DiceRollerType;
  /** Primary / normal dice values */
  normalDice: number[];
  /** Secondary dice values (Hunger, Rage, Despair, Nightmare, etc.) */
  secondaryDice: number[];
  /** Total calculated successes */
  successes: number;
  /** Margin of success (successes - difficulty) */
  margin: number;
  /** Result classification string (e.g. 'critical', 'messy_critical', 'success', 'failure') */
  resultType: string;
  /** Whether the roll is eligible for a standard Willpower reroll */
  canReroll: boolean;
  /** Whether Werewolf Rage reroll is available */
  canRageWillpowerReroll?: boolean;
  /** Whether Werewolf Brutal Gain choice is available */
  canBrutalGain?: boolean;
  /** Whether Hunter Despair/Overreach choice is available */
  canChooseFate?: boolean;
  /** Raw underlying result object from the specific system service */
  rawResult:
    | V5DiceResult
    | W5StandardResult
    | H5DiceResult
    | Wod20DiceResult
    | CodDiceResult
    | { sides: number; values: number[] };
}

/**
 * Parameters for rerolling specific dice in an existing roll result.
 */
export interface UnifiedRerollInput {
  /** Target game line */
  rollerType: DiceRollerType;
  /** Existing normal dice values */
  normalDice: number[];
  /** Existing secondary dice values */
  secondaryDice: number[];
  /** Difficulty of original roll */
  difficulty: number;
  /** Indices of normal dice selected to reroll */
  selectedNormalIndices: number[];
  /** Indices of secondary dice selected to reroll (e.g. Hunger/Rage) */
  selectedSecondaryIndices?: number[];
  /** Whether this is an automatic 3-die Willpower reroll */
  isWillpowerReroll?: boolean;
}

/**
 * Standardized outcome of a dice reroll.
 */
export interface UnifiedRerollResult {
  /** The roller type executed */
  rollerType: DiceRollerType;
  /** Updated full normal dice tray */
  newNormalDice: number[];
  /** Updated full secondary dice tray */
  newSecondaryDice: number[];
  /** Face values of selected normal dice BEFORE reroll */
  originalSelectedNormal: number[];
  /** Face values of selected secondary dice BEFORE reroll */
  originalSelectedSecondary: number[];
  /** Face values of selected normal dice AFTER reroll */
  newSelectedNormal: number[];
  /** Face values of selected secondary dice AFTER reroll */
  newSelectedSecondary: number[];
  /** Updated total successes */
  successes: number;
  /** Updated margin */
  margin: number;
  /** Updated result type */
  resultType: string;
  /** Whether further rerolls can be executed (false by default after reroll) */
  canReroll: boolean;
}

/**
 * Unified tabletop dice execution service.
 *
 * Provides a single, clean API for rolling and rerolling across all World of Darkness,
 * Chronicles of Darkness, and general dice mechanics. Encapsulates all domain dice logic
 * so that both Discord commands and Web/API controllers share identical behavior.
 */
export class UnifiedRollService {
  private readonly v5Dice: V5DiceService;
  private readonly w5Dice: W5DiceService;
  private readonly h5Dice: H5DiceService;
  private readonly wod20Dice: Wod20DiceService;
  private readonly codDice: CodDiceService;

  /**
   * Initializes the unified dice rolling service with underlying system services.
   *
   * @param v5Dice - Vampire 5th dice service
   * @param w5Dice - Werewolf 5th dice service
   * @param h5Dice - Hunter 5th dice service
   * @param wod20Dice - World of Darkness 20th Anniversary dice service
   * @param codDice - Chronicles of Darkness dice service
   */
  constructor(
    v5Dice?: V5DiceService,
    w5Dice?: W5DiceService,
    h5Dice?: H5DiceService,
    wod20Dice?: Wod20DiceService,
    codDice?: CodDiceService
  ) {
    this.v5Dice = v5Dice ?? new V5DiceService();
    this.w5Dice = w5Dice ?? new W5DiceService();
    this.h5Dice = h5Dice ?? new H5DiceService();
    this.wod20Dice = wod20Dice ?? new Wod20DiceService();
    this.codDice = codDice ?? new CodDiceService();
  }

  /**
   * Executes a tabletop dice roll according to the specified roller type and pool options.
   *
   * @param input - Roll parameters including pool size, secondary dice, and difficulty
   * @returns Standardized unified roll result
   */
  public roll(input: UnifiedRollInput): UnifiedRollResult {
    switch (input.rollerType) {
      case DiceRollerType.V5:
        return this.rollV5(input);
      case DiceRollerType.W5:
        return this.rollW5(input);
      case DiceRollerType.H5:
        return this.rollH5(input);
      case DiceRollerType.Wod20:
        return this.rollWod20(input);
      case DiceRollerType.Cod:
        return this.rollCod(input);
      case DiceRollerType.General:
      default:
        return this.rollGeneral(input);
    }
  }

  /**
   * Executes a reroll of selected dice from an existing roll.
   *
   * @param input - Reroll parameters including selected indices
   * @returns Standardized reroll result with differential history
   */
  public reroll(input: UnifiedRerollInput): UnifiedRerollResult {
    const selectedNormal = input.selectedNormalIndices;
    const selectedSecondary = input.selectedSecondaryIndices ?? [];

    const origSelectedNormal = selectedNormal.map(
      (idx) => input.normalDice[idx] ?? 1
    );
    const origSelectedSecondary = selectedSecondary.map(
      (idx) => input.secondaryDice[idx] ?? 1
    );

    let newNormal: number[] = [];
    let newSecondary: number[] = [];
    let successes: number;
    let margin: number;
    let resultType: string;

    if (input.rollerType === DiceRollerType.V5) {
      const syntheticV5: V5DiceResult = {
        pool: input.normalDice.length + input.secondaryDice.length,
        normalDice: input.normalDice.length,
        hungerDice: input.secondaryDice.length,
        difficulty: input.difficulty,
        blackDice: [...input.normalDice],
        redDice: [...input.secondaryDice],
        rerollHistory: [],
        successes: 0,
        criticalPairs: 0,
        margin: 0,
        messyCritical: false,
        bestialFailure: false,
        totalFailure: false,
        resultType: "success",
        canReroll: true,
        failedDiceIndices: [],
      };

      const res = this.v5Dice.reroll({
        diceIndices: selectedNormal.length > 0 ? selectedNormal : undefined,
        hungerDiceIndices:
          selectedSecondary.length > 0 ? selectedSecondary : undefined,
        originalRoll: syntheticV5,
      });

      newNormal = [...res.blackDice];
      newSecondary = [...res.redDice];
      successes = res.successes;
      margin = res.margin;
      resultType = res.resultType;
    } else if (input.rollerType === DiceRollerType.W5) {
      const syntheticW5: W5StandardResult = {
        pool: input.normalDice.length + input.secondaryDice.length,
        normalDice: input.normalDice.length,
        rageDice: input.secondaryDice.length,
        difficulty: input.difficulty,
        blackDice: [...input.normalDice],
        redDice: [...input.secondaryDice],
        rerollHistory: [],
        successes: 0,
        criticalPairs: 0,
        margin: 0,
        rageCritical: false,
        brutalOutcome: false,
        brutalCount: 0,
        brutalGainApplied: false,
        totalFailure: false,
        resultType: "success",
        canReroll: true,
        canRerollRage: true,
        failedDiceIndices: [],
        failedRageDiceIndices: [],
      };

      const res = this.w5Dice.reroll({
        diceIndices: selectedNormal,
        rageDiceIndices: selectedSecondary,
        originalRoll: syntheticW5,
      });

      newNormal = [...res.blackDice];
      newSecondary = [...res.redDice];
      successes = res.successes;
      margin = res.margin;
      resultType = res.resultType;
    } else {
      // General d10 reroll for WoD20, CofD, or arbitrary dice
      newNormal = [...input.normalDice];
      newSecondary = [...input.secondaryDice];
      for (const idx of selectedNormal) {
        newNormal[idx] = Math.floor(Math.random() * 10) + 1;
      }
      for (const idx of selectedSecondary) {
        newSecondary[idx] = Math.floor(Math.random() * 10) + 1;
      }
      successes = newNormal.filter((v) => v >= input.difficulty).length;
      margin = successes - input.difficulty;
      resultType = successes >= input.difficulty ? "success" : "failure";
    }

    const newSelectedNormal = selectedNormal.map((idx) => newNormal[idx] ?? 1);
    const newSelectedSecondary = selectedSecondary.map(
      (idx) => newSecondary[idx] ?? 1
    );

    return {
      rollerType: input.rollerType,
      newNormalDice: newNormal,
      newSecondaryDice: newSecondary,
      originalSelectedNormal: origSelectedNormal,
      originalSelectedSecondary: origSelectedSecondary,
      newSelectedNormal,
      newSelectedSecondary,
      successes,
      margin,
      resultType,
      canReroll: false,
    };
  }

  // --- Private system-specific execution helpers ---

  private rollV5(input: UnifiedRollInput): UnifiedRollResult {
    const res = this.v5Dice.roll({
      pool: input.effectivePool,
      hunger: input.secondaryDice,
      difficulty: input.difficulty,
      specialty: input.specialty ?? false,
    });

    return {
      rollerType: DiceRollerType.V5,
      normalDice: res.blackDice,
      secondaryDice: res.redDice,
      successes: res.successes,
      margin: res.margin,
      resultType: res.resultType,
      canReroll: Boolean(res.canReroll),
      rawResult: res,
    };
  }

  private rollW5(input: UnifiedRollInput): UnifiedRollResult {
    const res = this.w5Dice.roll({
      pool: input.effectivePool,
      rage: input.secondaryDice,
      difficulty: input.difficulty,
      specialty: input.specialty ?? false,
    });

    return {
      rollerType: DiceRollerType.W5,
      normalDice: res.blackDice,
      secondaryDice: res.redDice,
      successes: res.successes,
      margin: res.margin,
      resultType: res.resultType,
      canReroll: Boolean(res.canReroll),
      canRageWillpowerReroll: res.canRerollRage,
      canBrutalGain: res.brutalOutcome && !res.brutalGainApplied,
      rawResult: res,
    };
  }

  private rollH5(input: UnifiedRollInput): UnifiedRollResult {
    const normalPool = Math.max(0, input.effectivePool - input.secondaryDice);
    const res = this.h5Dice.roll({
      pool: normalPool,
      desperation: input.secondaryDice,
      difficulty: input.difficulty,
      specialty: input.specialty ?? false,
    });

    const isFate = res.resultType === "chooseYourFate";

    return {
      rollerType: DiceRollerType.H5,
      normalDice: res.blackDice,
      secondaryDice: res.purpleDice,
      successes: res.successes,
      margin: res.margin,
      resultType: res.resultType,
      canReroll: Boolean(res.canReroll),
      canChooseFate: isFate,
      rawResult: res,
    };
  }

  private rollWod20(input: UnifiedRollInput): UnifiedRollResult {
    const nightmareCount = Math.min(input.effectivePool, input.secondaryDice);
    const diff = Math.max(1, Math.min(10, input.difficulty));
    const res = this.wod20Dice.roll({
      pool: input.effectivePool,
      difficulty: diff,
      specialty: input.specialty ?? false,
      willpower: false,
      modifier: 0,
      nightmareDice: nightmareCount,
      cancelOnes: false,
    });

    return {
      rollerType: DiceRollerType.Wod20,
      normalDice: res.dice,
      secondaryDice: res.nightmareDice,
      successes: res.successes,
      margin: res.successes - diff,
      resultType: res.resultType,
      canReroll: true,
      rawResult: res,
    };
  }

  private rollCod(input: UnifiedRollInput): UnifiedRollResult {
    const res = this.codDice.roll({
      pool: input.effectivePool,
      targetNumber: 8,
      rerollThreshold: input.explodeThreshold ?? 10,
      rote: input.roteAction ?? false,
      bonus: 0,
      penalty: 0,
      willpower: false,
      specialty: input.specialty ?? false,
    });

    const diff = input.difficulty > 0 ? input.difficulty : 1;
    return {
      rollerType: DiceRollerType.Cod,
      normalDice: res.allDice,
      secondaryDice: [],
      successes: res.successes,
      margin: res.successes - diff,
      resultType: res.resultType,
      canReroll: true,
      rawResult: res,
    };
  }

  private rollGeneral(input: UnifiedRollInput): UnifiedRollResult {
    const sides = input.generalSides ?? 20;
    const rolls: number[] = [];
    for (let i = 0; i < input.effectivePool; i++) {
      rolls.push(Math.floor(Math.random() * sides) + 1);
    }
    const successes = rolls.filter((v) => v >= input.difficulty).length;
    const margin = successes - input.difficulty;

    return {
      rollerType: DiceRollerType.General,
      normalDice: rolls,
      secondaryDice: [],
      successes,
      margin,
      resultType: successes >= input.difficulty ? "success" : "failure",
      canReroll: false,
      rawResult: { sides, values: rolls },
    };
  }
}
