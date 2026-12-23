import type { CharacterData, WerewolfForm } from "@realm/common";
import { Splat } from "@realm/common";
import { CharacterFactory } from "../../entities/characters/character.factory";
import type { Werewolf5th } from "../../entities/characters/werewolf-5th.entity";
import type { Hunter5th } from "../../entities/characters/hunter-5th.entity";
import type { W5DiceService } from "./w5-dice.service";
import type { SpecialRollOutcome } from "./special-roll.service";

/**
 * Handles Werewolf 5th Edition Rage check.
 *
 * @param w5Dice - Werewolf dice service
 * @param params - Character or rage parameters
 * @returns Outcome with rage result
 */
export function handleW5RageCheck(
  w5Dice: W5DiceService,
  params: {
    character?: CharacterData;
    currentRage?: number;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Werewolf5th) {
    const w5 = CharacterFactory.create(character) as Werewolf5th;
    const res = w5.performRageCheck(w5Dice);
    const dice = [res.check.die];
    const msg = res.check.passed
      ? `🐺 **Rage Maintained!** (Rolled **${res.check.die}**, Rage remains at **${res.rageAfter}/5**).`
      : `⚡ **Rage Lost!** (Rolled **${res.check.die}**, Rage decreased to **${res.rageAfter}/5**).`;

    return {
      rollType: "w5_rage_check",
      dice,
      secondaryDice: [],
      passed: res.check.passed,
      successes: res.check.passed ? 1 : 0,
      summary: msg,
      updatedCharacter: w5.toData(),
      updatedSecondaryValue: res.rageAfter,
      accentColor: res.check.passed ? 0x2ecc71 : 0xe67e22,
      rawDetails: res,
    };
  }

  const currentRage = params.currentRage ?? 2;
  const check = w5Dice.rageCheck();
  const dice = [check.die];
  const newRage = check.passed ? currentRage : Math.max(0, currentRage - 1);
  const msg = check.passed
    ? `🐺 **Rage Maintained!** (Rolled **${check.die}**, Rage remains at **${newRage}/5**).`
    : `⚡ **Rage Lost!** (Rolled **${check.die}**, Rage decreased to **${newRage}/5**).`;

  return {
    rollType: "w5_rage_check",
    dice,
    secondaryDice: [],
    passed: check.passed,
    successes: check.passed ? 1 : 0,
    summary: msg,
    updatedSecondaryValue: newRage,
    accentColor: check.passed ? 0x2ecc71 : 0xe67e22,
    rawDetails: check,
  };
}

/**
 * Handles Werewolf Crinos form transformation.
 *
 * @param w5Dice - Werewolf dice service
 * @param params - Character parameters
 * @returns Outcome with Crinos shift result
 */
export function handleWerewolfCrinos(
  w5Dice: W5DiceService,
  params: {
    character?: CharacterData;
  }
): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Werewolf5th) {
    const w5 = CharacterFactory.create(character) as Werewolf5th;
    const doubleCheck = w5.performDoubleRageCheck(w5Dice);
    w5.setForm("crinos" as WerewolfForm);
    const dice = [doubleCheck.check.firstDie, doubleCheck.check.secondDie];
    const msg = `🌕 **Assumed Crinos Form!** (Rage: **${w5.rage}/5**).`;

    return {
      rollType: "w5_crinos_form",
      dice,
      secondaryDice: [],
      passed: doubleCheck.check.passed,
      successes: 1,
      summary: msg,
      updatedCharacter: w5.toData(),
      updatedSecondaryValue: w5.rage,
      accentColor: 0x9b59b6,
      rawDetails: doubleCheck,
    };
  }

  return {
    rollType: "w5_crinos_form",
    dice: [],
    secondaryDice: [],
    passed: true,
    successes: 1,
    summary: "🌕 **Assumed Crinos Form!**",
    accentColor: 0x9b59b6,
  };
}

/**
 * Handles Werewolf form shifting.
 *
 * @param params - Character and target form
 * @returns Outcome with shift result
 */
export function handleWerewolfShift(params: {
  character?: CharacterData;
  targetForm: WerewolfForm;
}): SpecialRollOutcome {
  const { character, targetForm } = params;

  if (character && character.splat === Splat.Werewolf5th) {
    const w5 = CharacterFactory.create(character) as Werewolf5th;
    w5.setForm(targetForm);

    return {
      rollType: "w5_shift_form",
      dice: [],
      secondaryDice: [],
      passed: true,
      successes: 1,
      summary: `🐾 **Shifted into ${targetForm.toUpperCase()} Form** (Rage: **${w5.rage}/5**).`,
      updatedCharacter: w5.toData(),
      updatedSecondaryValue: w5.rage,
      accentColor: 0x3498db,
    };
  }

  return {
    rollType: "w5_shift_form",
    dice: [],
    secondaryDice: [],
    passed: true,
    successes: 1,
    summary: `🐾 **Shifted into ${targetForm.toUpperCase()} Form**.`,
    accentColor: 0x3498db,
  };
}

/**
 * Handles Hunter 5th Edition Overreach resolution (+1 Danger).
 *
 * @param params - Character parameters
 * @returns Outcome with danger change
 */
export function handleHunterOverreach(params: {
  character?: CharacterData;
}): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Hunter5th) {
    const h5 = CharacterFactory.create(character) as Hunter5th;
    h5.increaseDanger(1);
    const msg = `⚠️ **Hunter Overreach:** Pushed limits! Danger increased to **${h5.danger}/5**!`;

    return {
      rollType: "h5_overreach",
      dice: [],
      secondaryDice: [],
      passed: true,
      successes: 1,
      summary: msg,
      updatedCharacter: h5.toData(),
      accentColor: 0xe67e22,
    };
  }

  return {
    rollType: "h5_overreach",
    dice: [],
    secondaryDice: [],
    passed: true,
    successes: 1,
    summary: "⚠️ **Hunter Overreach:** Pushed limits! Danger increased by +1.",
    accentColor: 0xe67e22,
  };
}

/**
 * Handles Hunter 5th Edition Despair recovery.
 *
 * @param params - Character parameters
 * @returns Outcome with despair status cleared
 */
export function handleHunterDespair(params: {
  character?: CharacterData;
}): SpecialRollOutcome {
  const { character } = params;

  if (character && character.splat === Splat.Hunter5th) {
    const h5 = CharacterFactory.create(character) as Hunter5th;
    h5.setDespair(false);
    const msg = `🕯️ **Despair Cleared:** Regained hope! Despair is cleared.`;

    return {
      rollType: "h5_despair",
      dice: [],
      secondaryDice: [],
      passed: true,
      successes: 1,
      summary: msg,
      updatedCharacter: h5.toData(),
      accentColor: 0x2ecc71,
    };
  }

  return {
    rollType: "h5_despair",
    dice: [],
    secondaryDice: [],
    passed: true,
    successes: 1,
    summary: `🕯️ **Despair Cleared:** Regained hope!`,
    accentColor: 0x2ecc71,
  };
}
