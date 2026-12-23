import { TextDisplayBuilder } from "discord.js";
import { Splat } from "@realm/common";
import { ActionBannerComponent } from "../common";
import {
  formatConsumableTracker,
  formatCounterTracker,
  formatDamageTracker5th,
  formatDotRating,
  formatHealthTracker20th,
  formatHumanityTracker5th,
  formatPoolFormulaLine,
  formatRollTitle,
  getSplatEmoji,
} from "../../utils";
import type { CharacterData } from "@realm/common";
import type { RollSessionStateData } from "../../../features/dice/roll-session.definitions";
import type { UIComponent } from "../../engine";

/**
 * Formats a camelCase trait key into Title Case.
 *
 * @param key - Raw camelCase key (e.g. "bloodPotency")
 * @returns Clean, formatted label (e.g. "Blood Potency")
 */
export function formatRollTraitLabel(key: string): string {
  const spaced = key.replace(/([A-Z])/g, " $1");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Props for `RollBuilderSummaryComponent`.
 */
export interface RollBuilderSummaryProps {
  /** Current roll session state */
  state: RollSessionStateData;
  /** Optional stored character record when rolling for a character */
  character?: CharacterData;
}

/**
 * Renders the ephemeral header for the `/roll` interactive builder:
 * - Optional Action Banner
 * - Title: `# <Splat Icon> <Roller Title>` (e.g. `# 🩸 Vampire (V5) — Dice Roller`)
 * - Subheader: `### <Character Name | User Name>`
 *
 * @param props - Builder state and optional character data
 * @returns `UIFragment` containing banner and header block
 */
export const RollBuilderSummaryComponent: UIComponent<
  RollBuilderSummaryProps
> = ({ state, character }) => {
  const splatIcon = character ? getSplatEmoji(character.splat) : "🎲";
  const title = formatRollTitle(state.rollerType, "Dice Roller");
  const authorName = character ? character.name : state.rollerName;

  const headerBlock = new TextDisplayBuilder().setContent(
    `# ${splatIcon} ${title}\n### ${authorName}`
  );

  return [ActionBannerComponent({ text: state.lastActionBanner }), headerBlock];
};

/**
 * Props for `RollBuilderCharacterStatsComponent`.
 */
export interface RollBuilderCharacterStatsProps {
  /** Authoritative character data record */
  character: CharacterData;
}

/**
 * Renders the character resource and damage trackers inside the builder:
 * - Hunger / Blood Potency
 * - Humanity
 * - Health
 * - Willpower
 *
 * @param props - Character data record
 * @returns `TextDisplayBuilder`
 */
export const RollBuilderCharacterStatsComponent: UIComponent<
  RollBuilderCharacterStatsProps
> = ({ character }) => {
  const lines: string[] = [];

  switch (character.splat) {
    case Splat.Vampire5th: {
      lines.push(
        `- **Hunger:** ${formatDotRating(character.hunger, 5)} *(${character.hunger}/5)*`,
        `- **Blood Potency:** ${formatDotRating(character.bloodPotency, 5)} *(${character.bloodPotency})*`,
        `- **Humanity:** ${formatHumanityTracker5th(character.humanity)}`,
        `- **Health:** ${formatDamageTracker5th(character.health, "health")}`,
        `- **Willpower:** ${formatDamageTracker5th(character.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Ghoul5th:
    case Splat.Human5th: {
      lines.push(
        `- **Humanity:** ${formatHumanityTracker5th(character.humanity)}`,
        `- **Health:** ${formatDamageTracker5th(character.health, "health")}`,
        `- **Willpower:** ${formatDamageTracker5th(character.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Werewolf5th: {
      lines.push(
        `- **Rage:** ${formatDotRating(character.rage, 5)} *(${character.rage}/5)* • **Form:** 🐺 **${character.form}**`,
        `- **Health:** ${formatDamageTracker5th(character.health, "health")}`,
        `- **Willpower:** ${formatDamageTracker5th(character.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Hunter5th: {
      lines.push(
        `- **Desperation:** ${formatDotRating(character.desperation, 5)} *(${character.desperation}/5)* • **Danger:** ${formatDotRating(character.danger, 5)} *(${character.danger}/5)*`,
        `- **Health:** ${formatDamageTracker5th(character.health, "health")}`,
        `- **Willpower:** ${formatDamageTracker5th(character.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Vampire20th: {
      lines.push(
        `- **Blood Pool:** ${formatConsumableTracker(character.bloodPool)}`,
        `- **Morality (${character.morality.name}):** ${formatDotRating(character.morality.value, 10)} *(${character.morality.value}/10)*`,
        `- **Health:** ${formatHealthTracker20th(character.health)}`,
        `- **Willpower:** ${formatCounterTracker(character.willpower, 10)}`
      );
      break;
    }

    case Splat.Changeling20th: {
      lines.push(
        `- **Glamour:** ${formatConsumableTracker(character.glamour)}`,
        `- **Banality:** ${formatCounterTracker(character.banality, 10)}`,
        `- **Imbalance / Nightmare:** ${formatCounterTracker(character.nightmare, 10)}`,
        `- **Health:** ${formatHealthTracker20th(character.health)}`,
        `- **Willpower:** ${formatCounterTracker(character.willpower, 10)}`
      );
      break;
    }

    case Splat.Werewolf20th: {
      lines.push(
        `- **Rage:** ${formatCounterTracker(character.rage, 10)}`,
        `- **Gnosis:** ${formatCounterTracker(character.gnosis, 10)}`,
        `- **Health:** ${formatHealthTracker20th(character.health)}`,
        `- **Willpower:** ${formatCounterTracker(character.willpower, 10)}`
      );
      break;
    }

    case Splat.Mage20th: {
      lines.push(
        `- **Arete:** ${formatDotRating(character.arete, 10)} *(${character.arete}/10)*`,
        `- **Quintessence:** ${character.quintessence.quintessence}/20 • **Paradox:** ${character.quintessence.paradox}/20`,
        `- **Health:** ${formatHealthTracker20th(character.health)}`,
        `- **Willpower:** ${formatCounterTracker(character.willpower, 10)}`
      );
      break;
    }

    default: {
      lines.push(
        `- **Health:** ${formatHealthTracker20th(character.health)}`,
        `- **Willpower:** ${formatCounterTracker(character.willpower, 10)}`
      );
      break;
    }
  }

  return new TextDisplayBuilder().setContent(lines.join("\n"));
};

/**
 * Props for `RollBuilderFormulaComponent`.
 */
export interface RollBuilderFormulaProps {
  /** Current roll session state */
  state: RollSessionStateData;
  /** Optional character data */
  character?: CharacterData;
  /** Resolved total dice pool count */
  effectivePool: number;
}

/**
 * Renders the pool formula breakdown matching the roll result card format:
 * `Pool (number): traits vs DC whatever`
 * Appends optional notes/comments if provided.
 *
 * @param props - Formula rendering parameters
 * @returns `TextDisplayBuilder`
 */
export const RollBuilderFormulaComponent: UIComponent<
  RollBuilderFormulaProps
> = ({ state, character, effectivePool }) => {
  const poolParts: string[] = [];

  if (
    character &&
    ((state.selectedTraits && state.selectedTraits.length > 0) ||
      state.selectedAttribute ||
      state.selectedSkill)
  ) {
    if (state.selectedTraits && state.selectedTraits.length > 0) {
      for (const t of state.selectedTraits) {
        poolParts.push(formatRollTraitLabel(t));
      }
    } else {
      if (state.selectedAttribute) {
        poolParts.push(formatRollTraitLabel(state.selectedAttribute));
      }
      if (state.selectedSkill) {
        poolParts.push(formatRollTraitLabel(state.selectedSkill));
      }
    }
  } else {
    poolParts.push(`Base Pool (${state.basePool})`);
  }

  if (state.bloodSurge) {
    poolParts.push("Surge Bonus");
  }
  if (state.trainedParticipants > 0) {
    poolParts.push(`+${state.trainedParticipants} Rite Participants`);
  }
  if (state.modifier !== 0) {
    poolParts.push(
      `Modifier (${state.modifier > 0 ? `+${state.modifier}` : state.modifier})`
    );
  }

  const formulaStr = poolParts.join(" + ");
  const formulaLine = formatPoolFormulaLine(
    effectivePool,
    formulaStr,
    state.difficulty,
    state.generalSides
  );

  const commentLine = state.comment ? `\n**Note:** *${state.comment}*` : "";

  return new TextDisplayBuilder().setContent(`${formulaLine}${commentLine}`);
};
