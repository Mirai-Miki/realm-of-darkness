import { DiceRollerType } from "@realm/common";
import type { CharacterData, Snowflake } from "@realm/common";
import type { UnifiedRollResult } from "@realm/core";
import type {
  ActionRowBuilder,
  MessageActionRowComponentBuilder,
} from "discord.js";
import {
  formatCodDiceTray,
  formatH5DiceTray,
  formatOutcomeText,
  formatPoolFormulaLine,
  formatRollTitle,
  formatV5DiceTray,
  formatW5DiceTray,
  formatWod20DiceTray,
  getOutcomeAccentColor,
  getSplatEmoji,
  RollPostActionsComponent,
} from "../../../ui";
export { formatOutcomeText, formatRollTitle, formatPoolFormulaLine };
import type { RollResultCardProps, UIFragment } from "../../../ui";
import {
  ROLL_HANDLER_ID,
  type RollSessionStateData,
} from "../roll-session.definitions";

/**
 * Standard Realm of Darkness skull outcome badge image URL.
 */
export const REALM_SKULL_IMAGE_URL =
  "https://cdn.discordapp.com/attachments/714050986947117076/886855116035084288/RealmOfDarknessSkullnoBNG.png";

/**
 * Default web links presented in the card top section.
 */
export const DEFAULT_CARD_LINKS =
  "[Website](https://realmofdarkness.app/) • [Codex](https://v5.realmofdarkness.app/)";

/**
 * Returns an outcome badge image URL for dramatic/critical or failing outcomes.
 *
 * @param resultType - Outcome string code
 * @returns Skull image URL or undefined
 */
export function getOutcomeImageUrl(resultType?: string): string | undefined {
  if (!resultType) return undefined;
  const lower = resultType.toLowerCase();
  if (
    lower.includes("messy") ||
    lower.includes("bestial") ||
    lower.includes("botch") ||
    lower.includes("rage_lost") ||
    lower.includes("rage_loss") ||
    lower.includes("torpor") ||
    lower === "failure" ||
    lower === "total_failure"
  ) {
    return REALM_SKULL_IMAGE_URL;
  }
  return undefined;
}

/**
 * Builds the visual dice tray emoji string for a given roll outcome.
 *
 * @param rollerType - Tabletop game line
 * @param normalDice - Primary dice rolled
 * @param secondaryDice - Secondary dice rolled (Hunger, Rage, Despair, Nightmare)
 * @param difficulty - Target difficulty
 * @returns Formatted emoji tray string
 */
export function formatTrayForRoller(
  rollerType: DiceRollerType,
  normalDice: readonly number[],
  secondaryDice: readonly number[],
  difficulty: number
): string {
  switch (rollerType) {
    case DiceRollerType.V5:
      return formatV5DiceTray(normalDice, secondaryDice);
    case DiceRollerType.W5:
      return formatW5DiceTray(normalDice, secondaryDice);
    case DiceRollerType.H5:
      return formatH5DiceTray(normalDice, secondaryDice);
    case DiceRollerType.Wod20:
      return formatWod20DiceTray(normalDice, difficulty, secondaryDice);
    case DiceRollerType.Cod:
      return formatCodDiceTray(normalDice);
    case DiceRollerType.General:
    default:
      return normalDice.length > 0 ? `🎲 **[${normalDice.join(", ")}]**` : "🎲";
  }
}

/**
 * Builds the bracketed text representation of rolled dice (e.g. `Dice: [8, 4] [1]`).
 *
 * @param normalDice - Primary dice
 * @param secondaryDice - Secondary dice
 * @returns Formatted bracketed dice string
 */
export function formatDiceLine(
  normalDice: readonly number[],
  secondaryDice: readonly number[]
): string {
  if (secondaryDice.length > 0) {
    return `Dice: \`[${normalDice.join(", ")}]\` \`[${secondaryDice.join(", ")}]\``;
  }
  return `Dice: \`[${normalDice.join(", ")}]\``;
}

/**
 * Constructs the standard `RollResultCardProps` object for rendering a result card embed.
 *
 * @param params - Card build parameters including outcome and character
 * @returns Fully constructed `RollResultCardProps`
 */
export function buildRollResultCard(params: {
  rollResult: UnifiedRollResult;
  title: string;
  rollerName: string;
  character?: CharacterData;
  difficulty: number;
  poolBreakdown?: string;
  diceLine: string;
  specialEffectsNote?: string;
  comment?: string;
  rerollDiff?: string;
  hungerWarning?: string;
  urls?: string;
  outcomeImageUrl?: string;
  actionRow?:
    | ActionRowBuilder<MessageActionRowComponentBuilder>
    | ActionRowBuilder<MessageActionRowComponentBuilder>[]
    | UIFragment;
  sessionId?: Snowflake;
  state?: RollSessionStateData;
  handlerId?: string;
}): RollResultCardProps {
  const { rollResult, character, rollerName, title } = params;
  const splatIcon = character ? getSplatEmoji(character.splat) : "🎲";
  const tray = formatTrayForRoller(
    rollResult.rollerType,
    rollResult.normalDice,
    rollResult.secondaryDice,
    params.difficulty
  );

  const postActions =
    params.actionRow !== undefined
      ? params.actionRow
      : params.sessionId && params.state
        ? (RollPostActionsComponent({
            handlerId: params.handlerId ?? ROLL_HANDLER_ID,
            sessionId: params.sessionId,
            state: params.state,
          }) ?? undefined)
        : undefined;

  const outcomeTitle = formatOutcomeText(rollResult.resultType);
  const marginStr =
    rollResult.margin >= 0 ? `+${rollResult.margin}` : `${rollResult.margin}`;

  return {
    diceTray: tray,
    accentColor: getOutcomeAccentColor(rollResult.resultType),
    title,
    authorLine: `${splatIcon} ${rollerName}`,
    thumbnailUrl: character?.avatarUrl ?? undefined,
    urls: params.urls ?? DEFAULT_CARD_LINKS,
    poolBreakdown: params.poolBreakdown,
    difficulty: params.difficulty,
    resultSummary: `Rolled: **${rollResult.successes} Successes** vs Diff ${params.difficulty} *(Margin: ${marginStr})*\n## ${outcomeTitle}`,
    diceBreakdown: params.diceLine,
    rerollDiff: params.rerollDiff,
    hungerWarning: params.hungerWarning,
    specialEffects: params.specialEffectsNote
      ? [params.specialEffectsNote]
      : undefined,
    notes: params.comment,
    actionRow: postActions,
    outcomeImageUrl:
      params.outcomeImageUrl !== undefined
        ? params.outcomeImageUrl
        : getOutcomeImageUrl(rollResult.resultType),
  };
}

/**
 * Constructs `RollResultCardProps` directly from session state for in-place card updates.
 *
 * @param params - Session state and context parameters
 * @returns Fully constructed `RollResultCardProps`
 */
export function buildCardFromState(params: {
  sessionId: Snowflake;
  state: RollSessionStateData;
  character?: CharacterData;
  handlerId?: string;
}): RollResultCardProps {
  const { sessionId, state, character, handlerId } = params;
  const splatIcon = character ? getSplatEmoji(character.splat) : "🎲";
  const tray = formatTrayForRoller(
    state.rollerType,
    state.lastNormalDice,
    state.lastSecondaryDice,
    state.difficulty
  );
  const origNormal = state.originalNormalDice ?? state.lastNormalDice;
  const origSecondary = state.originalSecondaryDice ?? state.lastSecondaryDice;
  const diceLine = formatDiceLine(origNormal, origSecondary);
  const cardTitle =
    state.lastRollTitle ?? formatRollTitle(state.rollerType, "Dice Roll");

  const outcomeType = state.lastOutcomeType ?? "SUCCESS";
  const outcomeTitle = formatOutcomeText(outcomeType);
  const margin = state.lastMargin ?? 0;
  const marginStr = margin >= 0 ? `+${margin}` : `${margin}`;

  const postActions = RollPostActionsComponent({
    handlerId: handlerId ?? ROLL_HANDLER_ID,
    sessionId,
    state,
  });

  return {
    diceTray: tray,
    accentColor: getOutcomeAccentColor(outcomeType),
    title: cardTitle,
    authorLine: `${splatIcon} ${state.rollerName}`,
    thumbnailUrl: character?.avatarUrl ?? undefined,
    urls: DEFAULT_CARD_LINKS,
    poolBreakdown: state.traitFormula,
    difficulty: state.difficulty,
    diceBreakdown: diceLine,
    rerollDiff: state.rerollDiffText,
    hungerWarning: state.rerollHungerWarning,
    specialEffects: state.lastSpecialEffectsNote
      ? [state.lastSpecialEffectsNote]
      : undefined,
    notes: state.comment,
    actionRow: postActions ?? undefined,
    resultSummary: `Rolled: **${state.lastTotalSuccesses} Successes** vs Diff ${state.difficulty} *(Margin: ${marginStr})*\n## ${outcomeTitle}`,
    outcomeImageUrl: getOutcomeImageUrl(outcomeType),
  };
}
