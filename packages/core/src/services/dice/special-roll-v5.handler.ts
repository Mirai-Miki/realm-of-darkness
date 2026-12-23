import type { CharacterData } from "@realm/common";
import { Splat } from "@realm/common";
import { CharacterFactory } from "../../entities/characters/character.factory";
import type { Vampire5th } from "../../entities/characters/vampire-5th.entity";
import type { V5DiceService } from "./v5-dice.service";
import { getBloodSurgeDice } from "./v5-dice.util";
import type { SpecialRollOutcome } from "./special-roll.service";

/**
 * Handles V5 Rouse Checks for characters or standalone pools.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or hunger context
 * @returns Outcome with updated hunger and dice results
 */
export function handleV5RouseCheck(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    currentHunger?: number;
    reroll?: boolean;
  }
): SpecialRollOutcome {
  const { character, reroll = false } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performRouseCheck(v5Dice, reroll);
    const dice =
      res.check.rerollDie !== undefined
        ? [res.check.die, res.check.rerollDie]
        : [res.check.die];
    const msg = res.check.passed
      ? `✅ **Success!** Hunger remains at **${res.hungerAfter}/5**.`
      : `🩸 **Failed!** Hunger increased to **${res.hungerAfter}/5**${res.torporRisk ? " — ⚠️ **Hunger 5 Torpor Risk!**" : ""}.`;

    return {
      rollType: reroll ? "rouse_reroll" : "rouse_check",
      dice,
      secondaryDice: [],
      passed: res.check.passed,
      successes: res.check.passed ? 1 : 0,
      summary: msg,
      updatedCharacter: v5.toData(),
      updatedSecondaryValue: res.hungerAfter,
      accentColor: res.check.passed ? 0x2ecc71 : 0xcd0e0e,
      rawDetails: res,
    };
  }

  const hunger = params.currentHunger ?? 1;
  const check = v5Dice.rouseCheck({ reroll });
  const newHunger = check.passed ? hunger : Math.min(5, hunger + 1);
  const dice =
    check.rerollDie !== undefined ? [check.die, check.rerollDie] : [check.die];
  const msg = check.passed
    ? `✅ **Success!** Hunger remains at **${newHunger}/5**.`
    : `🩸 **Failed!** Hunger increased to **${newHunger}/5**.`;

  return {
    rollType: reroll ? "rouse_reroll" : "rouse_check",
    dice,
    secondaryDice: [],
    passed: check.passed,
    successes: check.passed ? 1 : 0,
    summary: msg,
    updatedSecondaryValue: newHunger,
    accentColor: check.passed ? 0x2ecc71 : 0xcd0e0e,
    rawDetails: check,
  };
}

/**
 * Handles V5 Mend Superficial Health rolls and Rouse checks.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or blood potency/hunger context
 * @returns Outcome with healed damage and updated hunger
 */
export function handleV5MendSuperficial(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    bloodPotency?: number;
    currentHunger?: number;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performMendSuperficial(v5Dice);
    const dice = res.rouseCheck ? [res.rouseCheck.die] : [];

    return {
      rollType: "mend_superficial",
      dice,
      secondaryDice: [],
      passed: res.rouseCheck?.passed ?? true,
      successes: res.healAmount,
      summary: `Healed **${res.healAmount} Superficial Health** • Hunger is now **${res.hungerAfter}/5**.`,
      updatedCharacter: v5.toData(),
      updatedSecondaryValue: res.hungerAfter,
      accentColor: 0x2ecc71,
      rawDetails: res,
    };
  }

  const res = v5Dice.healSuperficialCheck({
    damageType: "health",
    bloodPotency: params.bloodPotency ?? 1,
    currentHunger: params.currentHunger ?? 1,
  });
  const dice = res.rouseCheck ? [res.rouseCheck.die] : [];

  return {
    rollType: "mend_superficial",
    dice,
    secondaryDice: [],
    passed: res.rouseCheck?.passed ?? true,
    successes: res.healAmount,
    summary: `Healed **${res.healAmount} Superficial Health** • Hunger is now **${res.hungerAfter}/5**.`,
    updatedSecondaryValue: res.hungerAfter,
    accentColor: 0x2ecc71,
    rawDetails: res,
  };
}

/**
 * Handles V5 Remorse Checks.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or humanity/stains context
 * @returns Outcome with humanity and stains results
 */
export function handleV5RemorseCheck(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    humanity?: number;
    stains?: number;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performRemorseCheck(v5Dice);
    const msg = res.passed
      ? `✨ **Remorse Succeeded!** Stains cleared, Humanity maintained at **${res.newHumanity}**.`
      : `💀 **Remorse Failed!** Humanity decreased to **${res.newHumanity}** (stains cleared).`;

    return {
      rollType: "remorse_check",
      dice: res.dice,
      secondaryDice: [],
      passed: res.passed,
      successes: res.successes,
      summary: msg,
      updatedCharacter: v5.toData(),
      accentColor: res.passed ? 0x2ecc71 : 0xcd0e0e,
      rawDetails: res,
    };
  }

  const humanity = params.humanity ?? 7;
  const stains = params.stains ?? 1;
  const res = v5Dice.remorseCheck({ humanity, stains });
  const msg = res.passed
    ? `✨ **Remorse Succeeded!** Stains cleared, Humanity maintained at **${res.newHumanity}**.`
    : `💀 **Remorse Failed!** Humanity decreased to **${res.newHumanity}** (stains cleared).`;

  return {
    rollType: "remorse_check",
    dice: res.dice,
    secondaryDice: [],
    passed: res.passed,
    successes: res.successes,
    summary: msg,
    accentColor: res.passed ? 0x2ecc71 : 0xcd0e0e,
    rawDetails: res,
  };
}

/**
 * Handles V5 Frenzy Resistance checks.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or frenzy parameters
 * @returns Outcome with successes and resistance verdict
 */
export function handleV5FrenzyCheck(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    difficulty?: number;
    modifier?: number;
    humanity?: number;
    willpower?: number;
  }
): SpecialRollOutcome {
  const { character, difficulty = 2, modifier = 0 } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performFrenzyCheck(v5Dice, difficulty, modifier);
    const msg =
      res.successes >= difficulty
        ? `🛡️ **Frenzy Resisted!** (${res.successes} vs Diff ${difficulty})`
        : `🔥 **Frenzy Succumbed!** (${res.successes} vs Diff ${difficulty})`;

    return {
      rollType: "frenzy_check",
      dice: res.blackDice,
      secondaryDice: [],
      passed: res.successes >= difficulty,
      successes: res.successes,
      summary: msg,
      accentColor: res.successes >= difficulty ? 0x2ecc71 : 0xcd0e0e,
      rawDetails: res,
    };
  }

  const humanity = params.humanity ?? 7;
  const undamagedWillpower = params.willpower ?? 5;
  const res = v5Dice.frenzyCheck({
    humanity,
    undamagedWillpower,
    difficulty,
    modifier,
  });
  const msg =
    res.successes >= difficulty
      ? `🛡️ **Frenzy Resisted!** (${res.successes} vs Diff ${difficulty})`
      : `🔥 **Frenzy Succumbed!** (${res.successes} vs Diff ${difficulty})`;

  return {
    rollType: "frenzy_check",
    dice: res.blackDice,
    secondaryDice: [],
    passed: res.successes >= difficulty,
    successes: res.successes,
    summary: msg,
    accentColor: res.successes >= difficulty ? 0x2ecc71 : 0xcd0e0e,
    rawDetails: res,
  };
}

/**
 * Handles Blood Surge activation and Rouse check.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or blood potency/hunger
 * @returns Outcome with surge dice added and hunger change
 */
export function handleV5BloodSurge(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    bloodPotency?: number;
    currentHunger?: number;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const surgeDice = getBloodSurgeDice(v5.bloodPotency);
    const rouse = v5.performRouseCheck(v5Dice, false);
    const msg = rouse.check.passed
      ? `🩸 **Blood Surge Activated:** +${surgeDice} dice added! Rouse check succeeded (Hunger remains at **${rouse.hungerAfter}/5**).`
      : `🩸 **Blood Surge Activated:** +${surgeDice} dice added! Rouse check failed (Hunger increased to **${rouse.hungerAfter}/5**).`;

    return {
      rollType: "blood_surge",
      dice: [rouse.check.die],
      secondaryDice: [],
      passed: rouse.check.passed,
      successes: surgeDice,
      summary: msg,
      updatedCharacter: v5.toData(),
      updatedSecondaryValue: rouse.hungerAfter,
      accentColor: 0xcd0e0e,
      rawDetails: { surgeDice, rouse },
    };
  }

  const bp = params.bloodPotency ?? 1;
  const hunger = params.currentHunger ?? 1;
  const surgeDice = getBloodSurgeDice(bp);
  const rouse = v5Dice.rouseCheck({});
  const newHunger = rouse.passed ? hunger : Math.min(5, hunger + 1);
  const msg = rouse.passed
    ? `🩸 **Blood Surge Activated:** +${surgeDice} dice added! Rouse check succeeded (Hunger remains at **${newHunger}/5**).`
    : `🩸 **Blood Surge Activated:** +${surgeDice} dice added! Rouse check failed (Hunger increased to **${newHunger}/5**).`;

  return {
    rollType: "blood_surge",
    dice: [rouse.die],
    secondaryDice: [],
    passed: rouse.passed,
    successes: surgeDice,
    summary: msg,
    updatedSecondaryValue: newHunger,
    accentColor: 0xcd0e0e,
    rawDetails: { surgeDice, rouse },
  };
}

/**
 * Handles Wake for the Night sequence.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or wake options
 * @returns Outcome with wake results
 */
export function handleV5WakeRoll(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    options?: {
      healAgg?: boolean;
      blushOfLife?: boolean;
      healWillpower?: boolean;
    };
  }
): SpecialRollOutcome {
  const { character, options } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performWakeRoll(v5Dice, options);
    const dice = [res.wakeRouse.die];
    const msg = `🌙 **Awakened for the Night:** Rouse check ${res.wakeRouse.passed ? "succeeded" : "failed"} (Hunger: **${res.hungerAfter}/5**).`;

    return {
      rollType: "wake_roll",
      dice,
      secondaryDice: [],
      passed: res.wakeRouse.passed,
      successes: res.wakeRouse.passed ? 1 : 0,
      summary: msg,
      updatedCharacter: v5.toData(),
      updatedSecondaryValue: res.hungerAfter,
      accentColor: 0x2c3e50,
      rawDetails: res,
    };
  }

  const res = v5Dice.wakeCheck({
    currentHunger: 1,
    humanity: 7,
    resolve: 2,
    composure: 2,
    healAgg: options?.healAgg ?? false,
    blushOfLife: options?.blushOfLife ?? false,
    healWillpower: options?.healWillpower ?? false,
  });
  const dice = [res.wakeRouse.die];
  const msg = `🌙 **Awakened for the Night:** Rouse check ${res.wakeRouse.passed ? "succeeded" : "failed"} (Hunger: **${res.hungerAfter}/5**).`;

  return {
    rollType: "wake_roll",
    dice,
    secondaryDice: [],
    passed: res.wakeRouse.passed,
    successes: res.wakeRouse.passed ? 1 : 0,
    summary: msg,
    updatedSecondaryValue: res.hungerAfter,
    accentColor: 0x2c3e50,
    rawDetails: res,
  };
}

/**
 * Handles Blush of Life Rouse checks.
 *
 * @param v5Dice - V5 dice service
 * @param params - Character or current hunger
 * @returns Outcome with blush check results
 */
export function handleV5BlushCheck(
  v5Dice: V5DiceService,
  params: {
    character?: CharacterData;
    currentHunger?: number;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Vampire5th) {
    const v5 = CharacterFactory.create(character) as Vampire5th;
    const res = v5.performRouseCheck(v5Dice, v5.humanity.total >= 8);
    const dice =
      res.check.rerollDie !== undefined
        ? [res.check.die, res.check.rerollDie]
        : [res.check.die];
    const msg = res.check.passed
      ? `🌹 **Blush of Life Active!** Rouse check succeeded (Hunger remains at **${res.hungerAfter}/5**).`
      : `🌹 **Blush of Life Failed!** Rouse check failed (Hunger increased to **${res.hungerAfter}/5**).`;

    return {
      rollType: "blush_check",
      dice,
      secondaryDice: [],
      passed: res.check.passed,
      successes: res.check.passed ? 1 : 0,
      summary: msg,
      updatedCharacter: v5.toData(),
      updatedSecondaryValue: res.hungerAfter,
      accentColor: 0xe91e63,
      rawDetails: res,
    };
  }

  const hunger = params.currentHunger ?? 1;
  const check = v5Dice.rouseCheck({ reroll: false });
  const newHunger = check.passed ? hunger : Math.min(5, hunger + 1);
  const msg = check.passed
    ? `🌹 **Blush of Life Active!** Rouse check succeeded (Hunger remains at **${newHunger}/5**).`
    : `🌹 **Blush of Life Failed!** Rouse check failed (Hunger increased to **${newHunger}/5**).`;

  return {
    rollType: "blush_check",
    dice: [check.die],
    secondaryDice: [],
    passed: check.passed,
    successes: check.passed ? 1 : 0,
    summary: msg,
    updatedSecondaryValue: newHunger,
    accentColor: 0xe91e63,
    rawDetails: check,
  };
}

/**
 * Handles V5 Blood Resonance rolls.
 *
 * @param v5Dice - V5 dice service
 * @param params - Optional resonance or minimum temperament override
 * @returns Outcome with resonance, temperament, and emotions
 */
export function handleV5ResonanceCheck(
  v5Dice: V5DiceService,
  params: {
    minTemperament?: boolean;
  } = {}
): SpecialRollOutcome {
  const res = v5Dice.resonanceRoll({
    minTemperament: params.minTemperament,
  });
  const dice = [
    ...(res.resonanceDie !== undefined ? [res.resonanceDie] : []),
    ...(res.temperamentDie !== undefined ? [res.temperamentDie] : []),
  ];
  const summary = `🍷 **Resonance: ${res.resonance.toUpperCase()}** (${res.temperament})\n• **Disciplines**: ${res.disciplines}\n• **Emotions**: ${res.emotions}`;

  return {
    rollType: "resonance_roll",
    dice,
    secondaryDice: [],
    passed: true,
    successes: 1,
    summary,
    accentColor: 0x9b59b6,
    rawDetails: res,
  };
}
