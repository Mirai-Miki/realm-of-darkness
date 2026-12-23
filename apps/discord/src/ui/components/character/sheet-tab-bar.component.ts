import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { Splat } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import {
  CharacterControl,
  CharacterSheetTab,
} from "../../../features/character/character-session.definitions";
import type { CharacterData, Snowflake } from "@realm/common";
import type { UIComponent } from "../../engine";

/**
 * Props for `SheetTabBarComponent`.
 */
export interface SheetTabBarProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Currently active tab */
  activeTab: CharacterSheetTab;
  /** Optional character data to append quick primary resource (+/-) buttons on Row 1 */
  character?: CharacterData;
}

/**
 * Renders the top-level tab navigation buttons on the character sheet, and optionally
 * appends quick primary splat resource adjustment buttons (e.g. `+/- Hunger`, `+/- Rage`,
 * `+/- Desperation`, `+/- Blood`) in the remaining 2 slots of Row 1.
 *
 * @param props - Tab state, session identifier, and optional character record
 * @returns `ActionRowBuilder<ButtonBuilder>`
 */
export const SheetTabBarComponent: UIComponent<SheetTabBarProps> = (props) => {
  const isTrackers = props.activeTab === CharacterSheetTab.Trackers;
  const isTraits = props.activeTab === CharacterSheetTab.Traits;
  const isEffects = props.activeTab === CharacterSheetTab.Effects;
  const isDelete = props.activeTab === CharacterSheetTab.Delete;

  const trackersBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        CharacterControl.TabTrackers
      )
    )
    .setLabel("📊 Trackers")
    .setStyle(isTrackers ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const traitsBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        CharacterControl.TabTraits
      )
    )
    .setLabel("📜 Traits")
    .setStyle(isTraits ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const effectsBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        CharacterControl.TabEffects
      )
    )
    .setLabel("✨ Effects")
    .setStyle(isEffects ? ButtonStyle.Primary : ButtonStyle.Secondary);

  const deleteBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        CharacterControl.TabDelete
      )
    )
    .setLabel("🗑️ Delete")
    .setStyle(isDelete ? ButtonStyle.Danger : ButtonStyle.Secondary);

  // Trackers tab keeps 3 tabs + 2 primary resource buttons to fit Discord's 5-button row limit.
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    ...(isTrackers && props.character
      ? [trackersBtn, traitsBtn, deleteBtn]
      : [trackersBtn, traitsBtn, effectsBtn, deleteBtn])
  );

  // If on the Trackers tab and character is provided, add the 2 primary splat resource buttons
  if (isTrackers && props.character) {
    const { character, handlerId, sessionId } = props;
    if (character.splat === Splat.Vampire5th) {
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
          .setDisabled(character.hunger <= 0),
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
          .setDisabled(character.hunger >= 5)
      );
    } else if (character.splat === Splat.Werewolf5th) {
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
          .setDisabled(character.rage <= 0),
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
          .setDisabled(character.rage >= 5)
      );
    } else if (character.splat === Splat.Hunter5th) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(
            encodeSessionCustomId(
              handlerId,
              sessionId,
              CharacterControl.DecreaseDesperation
            )
          )
          .setLabel("- Desperation")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(character.desperation <= 0),
        new ButtonBuilder()
          .setCustomId(
            encodeSessionCustomId(
              handlerId,
              sessionId,
              CharacterControl.IncreaseDesperation
            )
          )
          .setLabel("+ Desperation")
          .setStyle(ButtonStyle.Danger)
          .setDisabled(character.desperation >= 5)
      );
    } else if (character.splat === Splat.Vampire20th) {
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
          .setDisabled(character.bloodPool.current <= 0),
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
          .setDisabled(character.bloodPool.current >= character.bloodPool.total)
      );
    }
  }

  return row;
};
