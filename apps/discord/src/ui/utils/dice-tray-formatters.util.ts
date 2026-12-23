import { Emojis } from "@realm/assets";
import { resolveEmoji } from "./emoji-resolver.util";
import { DiceEmojiTheme } from "./splat-visuals.util";

/**
 * Renders a Vampire 5th Edition (V5) dice tray using custom V5 dice emojis.
 *
 * @param normalDice - Rolled normal dice faces (`1..10`)
 * @param hungerDice - Rolled Hunger dice faces (`1..10`)
 * @param theme - Optional visual theme (`default` or `wod`)
 * @returns Space-separated custom dice emoji string
 */
export function formatV5DiceTray(
  normalDice: readonly number[],
  hungerDice: readonly number[],
  theme: DiceEmojiTheme = DiceEmojiTheme.Default
): string {
  const set =
    theme === DiceEmojiTheme.Wod ? Emojis.Dice.V5.Wod : Emojis.Dice.V5.Default;

  // Sort dice highest to lowest for clean visual grouping while keeping normal & hunger distinct
  const sortedNormal = [...normalDice].sort((a, b) => b - a);
  const sortedHunger = [...hungerDice].sort((a, b) => b - a);

  const normalTokens = sortedNormal.map((face) => {
    if (face === 10) return resolveEmoji(set.Primary.Crit);
    if (face >= 6) return resolveEmoji(set.Primary.Pass);
    return resolveEmoji(set.Primary.Fail);
  });

  const hungerTokens = sortedHunger.map((face) => {
    if (face === 10) return resolveEmoji(set.Secondary.Crit);
    if (face >= 6) return resolveEmoji(set.Secondary.Pass);
    if (face === 1) return resolveEmoji(set.Secondary.Bestial);
    return resolveEmoji(set.Secondary.Fail);
  });

  return [...normalTokens, ...hungerTokens].join(" ");
}

/**
 * Renders a Werewolf 5th Edition (W5) dice tray using custom W5 dice emojis.
 *
 * @param normalDice - Rolled normal dice faces (`1..10`)
 * @param rageDice - Rolled Rage dice faces (`1..10`)
 * @param theme - Optional visual theme (`default` or `wod`)
 * @returns Space-separated custom dice emoji string
 */
export function formatW5DiceTray(
  normalDice: readonly number[],
  rageDice: readonly number[],
  theme: DiceEmojiTheme = DiceEmojiTheme.Default
): string {
  const set =
    theme === DiceEmojiTheme.Wod ? Emojis.Dice.W5.Wod : Emojis.Dice.W5.Default;

  const sortedNormal = [...normalDice].sort((a, b) => b - a);
  const sortedRage = [...rageDice].sort((a, b) => b - a);

  const normalTokens = sortedNormal.map((face) => {
    if (face === 10) return resolveEmoji(set.Primary.Crit);
    if (face >= 6) return resolveEmoji(set.Primary.Pass);
    return resolveEmoji(set.Primary.Fail);
  });

  const rageTokens = sortedRage.map((face) => {
    if (face === 10) return resolveEmoji(set.Secondary.Crit);
    if (face >= 6) return resolveEmoji(set.Secondary.Pass);
    if (face <= 2) return resolveEmoji(set.Secondary.Brutal);
    return resolveEmoji(set.Secondary.Fail);
  });

  return [...normalTokens, ...rageTokens].join(" ");
}

/**
 * Renders a Hunter 5th Edition (H5) dice tray using custom H5 dice emojis.
 *
 * @param normalDice - Rolled normal dice faces (`1..10`)
 * @param desperationDice - Rolled Desperation dice faces (`1..10`)
 * @param theme - Optional visual theme (`default` or `wod`)
 * @returns Space-separated custom dice emoji string
 */
export function formatH5DiceTray(
  normalDice: readonly number[],
  desperationDice: readonly number[],
  theme: DiceEmojiTheme = DiceEmojiTheme.Default
): string {
  const set =
    theme === DiceEmojiTheme.Wod ? Emojis.Dice.H5.Wod : Emojis.Dice.H5.Default;

  const sortedNormal = [...normalDice].sort((a, b) => b - a);
  const sortedDesperation = [...desperationDice].sort((a, b) => b - a);

  const normalTokens = sortedNormal.map((face) => {
    if (face === 10) return resolveEmoji(set.Primary.Crit);
    if (face >= 6) return resolveEmoji(set.Primary.Pass);
    return resolveEmoji(set.Primary.Fail);
  });

  const desperationTokens = sortedDesperation.map((face) => {
    if (face === 10) return resolveEmoji(set.Secondary.Crit);
    if (face >= 6) return resolveEmoji(set.Secondary.Pass);
    if (face === 1) return resolveEmoji(set.Secondary.Choice);
    return resolveEmoji(set.Secondary.Fail);
  });

  return [...normalTokens, ...desperationTokens].join(" ");
}

/**
 * Helper to look up a numbered WoD20 die emoji by face (`1..10`) and pass/fail state.
 */
function getWod20DieEmoji(
  face: number,
  isPass: boolean,
  isBotch: boolean
): string {
  const set = Emojis.Dice.Wod20.Default;
  if (isBotch) {
    return resolveEmoji(set.Fail.Botch);
  }
  const clamped = Math.max(1, Math.min(10, face));
  const key = `N${clamped}` as keyof typeof set.Pass;
  const hash = isPass ? set.Pass[key] : set.Fail[key];
  return resolveEmoji(hash);
}

/**
 * Renders a World of Darkness 20th Anniversary (WoD20) dice tray using numbered d10 custom emojis.
 *
 * @param dice - Rolled normal d10 faces (`1..10`)
 * @param difficulty - Target number (`2..10`)
 * @param nightmareDice - Optional Changeling 20th Nightmare dice faces (`1..10`)
 * @returns Space-separated custom dice emoji string
 */
export function formatWod20DiceTray(
  dice: readonly number[],
  difficulty: number,
  nightmareDice: readonly number[] = []
): string {
  const sortedDice = [...dice].sort((a, b) => b - a);
  const normalTokens = sortedDice.map((face) =>
    getWod20DieEmoji(face, face >= difficulty, face === 1)
  );

  const nightmareTokens = [...nightmareDice]
    .sort((a, b) => b - a)
    .map(
      (face) =>
        `${resolveEmoji(Emojis.Dice.Wod20.Default.Nightmare)}(**${face}**)`
    );

  return [...normalTokens, ...nightmareTokens].join(" ");
}

/**
 * Renders a Chronicles of Darkness (CofD) dice tray using numbered d10 custom emojis.
 *
 * @param dice - Rolled d10 faces (`1..10`)
 * @param isChanceDie - Whether this roll was a single chance die (success only on 10, dramatic failure on 1)
 * @returns Space-separated custom dice emoji string
 */
export function formatCodDiceTray(
  dice: readonly number[],
  isChanceDie = false
): string {
  const target = isChanceDie ? 10 : 8;
  const sortedDice = [...dice].sort((a, b) => b - a);
  return sortedDice
    .map((face) =>
      getWod20DieEmoji(face, face >= target, isChanceDie && face === 1)
    )
    .join(" ");
}
