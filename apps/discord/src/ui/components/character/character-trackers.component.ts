import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextDisplayBuilder,
} from "discord.js";
import { Splat } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import { CharacterControl } from "../../../features/character/character-session.definitions";
import {
  formatConsumableTracker,
  formatCounterTracker,
  formatDamageTracker5th,
  formatDotRating,
  formatHealthTracker20th,
  formatHumanityTracker5th,
} from "../../utils";
import type { CharacterData, Snowflake } from "@realm/common";
import type { UIComponent } from "../../engine";

/**
 * Formats a visual box tracker string (e.g. `🩸🩸▫️▫️▫️ (2/5)`).
 *
 * @param filled - Number of filled boxes
 * @param max - Maximum number of boxes
 * @param icon - Emoji or symbol for filled boxes
 * @returns Formatted tracker line
 */
export function formatTrackerBoxes(
  filled: number,
  max: number,
  icon: string
): string {
  const safeFilled = Math.max(0, Math.min(filled, max));
  const empty = Math.max(0, max - safeFilled);
  return `${icon.repeat(safeFilled)}${"▫️".repeat(empty)} (${safeFilled}/${max})`;
}

/**
 * Props for `CharacterTrackersComponent`.
 */
export interface CharacterTrackersProps {
  /** Authoritative character data record */
  character: CharacterData;
}

/**
 * Renders the visual resource trackers appropriate to the character's splat
 * using custom application emojis from `@realm/assets`.
 *
 * @param props - Character data record
 * @returns `TextDisplayBuilder` containing formatted tracker bars
 */
export const CharacterTrackersComponent: UIComponent<
  CharacterTrackersProps
> = ({ character }) => {
  const splatLines: string[] = [];
  const healthLines: string[] = [];

  switch (character.splat) {
    case Splat.Vampire5th: {
      const v5 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Hunger:** ${formatDotRating(v5.hunger, 5)}  *(${v5.hunger}/5)* • **Blood Potency:** ${formatDotRating(v5.bloodPotency, 5)}  *(${v5.bloodPotency})*`
      );
      if (v5.hunger >= 5) {
        splatLines.push(
          `↳ ⚠️ *Hunger is at 5! You can no longer intentionally rouse the blood (p.211).*`
        );
      }
      splatLines.push(`**Humanity:** ${formatHumanityTracker5th(v5.humanity)}`);
      healthLines.push(
        `**Health:** ${formatDamageTracker5th(v5.health, "health")}`
      );
      healthLines.push(
        `**Willpower:** ${formatDamageTracker5th(v5.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Ghoul5th:
    case Splat.Human5th: {
      const m5 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(`**Humanity:** ${formatHumanityTracker5th(m5.humanity)}`);
      healthLines.push(
        `**Health:** ${formatDamageTracker5th(m5.health, "health")}`
      );
      healthLines.push(
        `**Willpower:** ${formatDamageTracker5th(m5.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Werewolf5th: {
      const w5 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Rage:** ${formatDotRating(w5.rage, 5)}  *(${w5.rage}/5)* • **Form:** 🐺 **${w5.form}**${w5.form === "Crinos" ? " *(+4 Health active)*" : ""}`
      );
      splatLines.push(
        `**Harano:** ${formatDotRating(w5.harano, 5)} *(${w5.harano}/5)* • **Hauglosk:** ${formatDotRating(w5.hauglosk, 5)} *(${w5.hauglosk}/5)*`
      );
      healthLines.push(
        `**Health:** ${formatDamageTracker5th(w5.health, "health")}`
      );
      healthLines.push(
        `**Willpower:** ${formatDamageTracker5th(w5.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Hunter5th: {
      const h5 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Desperation:** ${formatDotRating(h5.desperation, 5)} *(${h5.desperation}/5)* • **Danger:** ${formatDotRating(h5.danger, 5)} *(${h5.danger}/5)*`
      );
      splatLines.push(
        `**Status:** ${h5.despair ? "❌ **In Despair** (Devil's Bargain active)" : "✅ Clear"}`
      );
      healthLines.push(
        `**Health:** ${formatDamageTracker5th(h5.health, "health")}`
      );
      healthLines.push(
        `**Willpower:** ${formatDamageTracker5th(h5.willpower, "willpower")}`
      );
      break;
    }

    case Splat.Vampire20th: {
      const v20 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Blood Pool:** ${formatConsumableTracker(v20.bloodPool)}`
      );
      splatLines.push(
        `**Morality (${v20.morality.name}):** ${formatDotRating(v20.morality.value, 10)} *(${v20.morality.value}/10)*`
      );
      healthLines.push(`**Health:** ${formatHealthTracker20th(v20.health)}`);
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(v20.willpower, 10)}`
      );
      break;
    }

    case Splat.Ghoul20th: {
      const g20 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Blood:** ${g20.blood} • **Vitae:** ${g20.vitae} • **Humanity:** ${formatDotRating(g20.humanity, 10)} *(${g20.humanity}/10)*`
      );
      healthLines.push(`**Health:** ${formatHealthTracker20th(g20.health)}`);
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(g20.willpower, 10)}`
      );
      break;
    }

    case Splat.Werewolf20th: {
      const w20 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(`**Rage:** ${formatConsumableTracker(w20.rage)}`);
      splatLines.push(`**Gnosis:** ${formatConsumableTracker(w20.gnosis)}`);
      healthLines.push(`**Health:** ${formatHealthTracker20th(w20.health)}`);
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(w20.willpower, 10)}`
      );
      break;
    }

    case Splat.Mage20th: {
      const m20 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(
        `**Arete:** ${formatDotRating(m20.arete, 10)} *(${m20.arete}/10)*`
      );
      splatLines.push(
        `**Quintessence:** ${m20.quintessence.quintessence}/20 • **Paradox:** ${m20.quintessence.paradox}/20 *(Available Wheel Cap: ${20 - m20.quintessence.paradox})*`
      );
      healthLines.push(`**Health:** ${formatHealthTracker20th(m20.health)}`);
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(m20.willpower, 10)}`
      );
      break;
    }

    case Splat.Changeling20th: {
      const c20 = character;
      splatLines.push("### Splat Resources");
      splatLines.push(`**Glamour:** ${formatConsumableTracker(c20.glamour)}`);
      splatLines.push(
        `**Banality:** ${formatCounterTracker(c20.banality, 10)}`
      );
      splatLines.push(
        `**Imbalance / Nightmare:** ${formatCounterTracker(c20.nightmare, 10)}`
      );
      healthLines.push(`**Health:** ${formatHealthTracker20th(c20.health)}`);
      healthLines.push(
        `**Chimerical Health:** ${formatHealthTracker20th(c20.chimericalHealth)}`
      );
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(c20.willpower, 10)}`
      );
      break;
    }

    default: {
      const c20 = character;
      healthLines.push(`**Health:** ${formatHealthTracker20th(c20.health)}`);
      healthLines.push(
        `**Willpower:** ${formatCounterTracker(c20.willpower, 10)}`
      );
      break;
    }
  }

  const allLines: string[] = [];
  if (splatLines.length > 0) {
    allLines.push(...splatLines);
  }
  if (healthLines.length > 0) {
    allLines.push("### Health & Condition", ...healthLines);
  }

  return new TextDisplayBuilder().setContent(allLines.join("\n"));
};

/**
 * Props for `TrackerQuickButtonsComponent`.
 */
export interface TrackerQuickButtonsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Full character data record */
  character: CharacterData;
}

/**
 * Renders the splat-adaptive instant adjustment button row for tracker follow-up views.
 *
 * @param props - Button wiring and character data
 * @returns `ActionRowBuilder<ButtonBuilder>`
 */
export const TrackerQuickButtonsComponent: UIComponent<
  TrackerQuickButtonsProps
> = ({ handlerId, sessionId, character }) => {
  const row = new ActionRowBuilder<ButtonBuilder>();

  if (character.splat === Splat.Vampire5th) {
    const v5 = character;
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.DecreaseHunger
          )
        )
        .setLabel("- Hunger")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(v5.hunger <= 0),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.IncreaseHunger
          )
        )
        .setLabel("+ Hunger")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(v5.hunger >= 5),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.DecreaseWillpower
          )
        )
        .setLabel("- Willpower Dmg")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(v5.willpower.superficial <= 0),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.IncreaseWillpower
          )
        )
        .setLabel("+ Willpower Dmg")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(v5.willpower.superficial >= v5.willpower.total)
    );
  } else if (character.splat === Splat.Werewolf5th) {
    const w5 = character;
    const isCrinos = w5.form === "Crinos";
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.DecreaseRage
          )
        )
        .setLabel("- Rage")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(w5.rage <= 0),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.IncreaseRage
          )
        )
        .setLabel("+ Rage")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(w5.rage >= 5),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            isCrinos
              ? CharacterControl.ShiftHomid
              : CharacterControl.ShiftCrinos
          )
        )
        .setLabel(isCrinos ? "👤 Shift Homid" : "🐺 Shift Crinos")
        .setStyle(isCrinos ? ButtonStyle.Secondary : ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.IncreaseWillpower
          )
        )
        .setLabel("+ Willpower Dmg")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(w5.willpower.superficial >= w5.willpower.total)
    );
  } else if (character.splat === Splat.Vampire20th) {
    const v20 = character;
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.SpendBlood
          )
        )
        .setLabel("- Blood")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(v20.bloodPool.current <= 0),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.SlakeBlood
          )
        )
        .setLabel("+ Blood")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(v20.bloodPool.current >= v20.bloodPool.total),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.SpendWillpower
          )
        )
        .setLabel("- Willpower")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(v20.willpower.current <= 0),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.RestoreWillpower
          )
        )
        .setLabel("+ Willpower")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(v20.willpower.current >= v20.willpower.total)
    );
  } else {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.DecreaseWillpower
          )
        )
        .setLabel("- Willpower")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.IncreaseWillpower
          )
        )
        .setLabel("+ Willpower")
        .setStyle(ButtonStyle.Primary)
    );
  }

  return row;
};
