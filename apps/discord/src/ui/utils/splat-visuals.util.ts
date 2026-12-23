import { Emojis } from "@realm/assets";
import { DiceRollerType, Splat } from "@realm/common";
import { resolveEmoji } from "./emoji-resolver.util";

/**
 * Supported visual themes for 5th Edition custom dice emojis.
 */
export const DiceEmojiTheme = {
  Default: "default",
  Wod: "wod",
} as const;

/**
 * Type representing a supported dice emoji theme.
 */
export type DiceEmojiTheme =
  (typeof DiceEmojiTheme)[keyof typeof DiceEmojiTheme];

/**
 * Returns the signature custom emoji string for a given character splat.
 *
 * @param splat - The character splat identifier
 * @returns Formatted Discord emoji string
 */
export function getSplatEmoji(splat: Splat): string {
  switch (splat) {
    case Splat.Vampire5th:
    case Splat.Vampire20th:
      return resolveEmoji(Emojis.Misc.Ankh.RedFangs);
    case Splat.Ghoul5th:
    case Splat.Ghoul20th:
      return resolveEmoji(Emojis.Misc.Ankh.MiscAnkhRed);
    case Splat.Werewolf5th:
    case Splat.Werewolf20th:
      return resolveEmoji(Emojis.Dice.W5.Default.Secondary.Pass);
    case Splat.Hunter5th:
      return resolveEmoji(Emojis.Dice.H5.Default.Secondary.Pass);
    case Splat.Changeling20th:
    case Splat.Mage20th:
      return resolveEmoji(Emojis.Misc.Butterfly);
    default:
      return resolveEmoji(Emojis.Misc.Ankh.Black);
  }
}

/**
 * Resolves an outcome accent color (in RGB integer format) for Components V2 Cards.
 *
 * Matches legacy outcome colors:
 * - Critical Win: Gold (`0xd4af37`)
 * - Messy Critical / Bestial: Red (`0xcd0e0e`)
 * - Success / Win: Emerald Green (`0x2ecc71`)
 * - Botch: Deep Blood Red (`0x8b0000`)
 * - Failure: Dark Slate (`0x34495e`)
 * - Default: WoD Blue (`0x3498db`)
 *
 * @param outcome - Roll outcome string (e.g. "critical", "messy_critical", "success", "failure", "bestial_failure")
 * @returns RGB integer color code
 */
export function getOutcomeAccentColor(outcome?: string): number {
  if (!outcome) {
    return 0x3498db;
  }
  const lower = outcome.toLowerCase();
  if (lower.includes("messy") || lower.includes("bestial")) {
    return 0xcd0e0e;
  }
  if (lower.includes("crit")) {
    return 0xd4af37;
  }
  if (
    lower.includes("win") ||
    lower.includes("sux") ||
    lower.includes("pass") ||
    lower.includes("success")
  ) {
    return 0x2ecc71;
  }
  if (lower.includes("botch")) {
    return 0x8b0000;
  }
  if (lower.includes("fail")) {
    return 0x34495e;
  }
  return 0x3498db;
}

/**
 * Formats a clean roller title displaying the roller type and roll type.
 * E.g. "Vampire (V5) — Dice Roll", "Vampire (V5) — Rouse Check", "Werewolf (W5) — Frenzy Check"
 *
 * @param rollerType - Tabletop system line
 * @param rollType - Subtype or check name (defaults to "Dice Roll")
 * @returns Clean, formatted header string
 */
export function formatRollTitle(
  rollerType: DiceRollerType,
  rollType: string = "Dice Roll"
): string {
  const labels: Record<DiceRollerType, string> = {
    [DiceRollerType.V5]: "Vampire (V5)",
    [DiceRollerType.W5]: "Werewolf (W5)",
    [DiceRollerType.H5]: "Hunter (H5)",
    [DiceRollerType.Wod20]: "WoD 20th",
    [DiceRollerType.Cod]: "CofD",
    [DiceRollerType.General]: "General Dice",
  };
  const system = labels[rollerType] ?? rollerType.toUpperCase();
  return `${system} — ${rollType}`;
}

/**
 * Formats the pool formula breakdown line with effective pool count and DC.
 * E.g. `**Pool (7):** Strength (3) + Brawl (4) + Blood Surge (+2) vs DC 2`
 *
 * @param effectivePool - Total dice count
 * @param formula - Trait or modifier breakdown string
 * @param difficulty - Target DC
 * @param sides - Dice sides (for general dice)
 * @returns Formatted formula line
 */
export function formatPoolFormulaLine(
  effectivePool: number,
  formula?: string,
  difficulty?: number,
  sides?: number
): string {
  const dcSuffix =
    difficulty !== undefined && difficulty > 0 ? ` vs DC ${difficulty}` : "";
  const body = formula
    ? formula
    : sides
      ? `${effectivePool}d${sides}`
      : `${effectivePool}d10`;
  return `**Pool (${effectivePool}):** ${body}${dcSuffix}`;
}
