import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import { ChronicleGame } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import { ChronicleControl } from "../../../features/chronicle/chronicle-session.definitions";
import type { Snowflake } from "@realm/common";
import type { UIComponent } from "../../engine";

/**
 * Props for `GameEditionSelectComponent`.
 */
export interface GameEditionSelectProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Currently active game line */
  currentGame: ChronicleGame;
}

/**
 * Renders the select dropdown menu for changing a chronicle's default game system.
 *
 * @param props - Game system select configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const GameEditionSelectComponent: UIComponent<
  GameEditionSelectProps
> = ({ handlerId, sessionId, currentGame }) => {
  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        ChronicleControl.SelectVersionMenu
      )
    )
    .setPlaceholder("Choose default game system...")
    .addOptions([
      new StringSelectMenuOptionBuilder()
        .setLabel("Vampire: The Masquerade 5th Edition (V5)")
        .setDescription("Uses Hunger dice, Rouse checks, and V5 mechanics")
        .setValue(ChronicleGame.Vampire5th)
        .setDefault(currentGame === ChronicleGame.Vampire5th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Werewolf: The Apocalypse 5th Edition (W5)")
        .setDescription("Uses Rage dice, Brutal outcomes, and W5 mechanics")
        .setValue(ChronicleGame.Werewolf5th)
        .setDefault(currentGame === ChronicleGame.Werewolf5th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Hunter: The Reckoning 5th Edition (H5)")
        .setDescription(
          "Uses Desperation dice, Overreach/Despair, and H5 mechanics"
        )
        .setValue(ChronicleGame.Hunter5th)
        .setDefault(currentGame === ChronicleGame.Hunter5th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Vampire: The Masquerade 20th Anniversary (V20)")
        .setDescription("Classic d10 dice pools with variable difficulties")
        .setValue(ChronicleGame.Vampire20th)
        .setDefault(currentGame === ChronicleGame.Vampire20th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Werewolf: The Apocalypse 20th Anniversary (W20)")
        .setDescription("Classic d10 dice pools with Rage & Gnosis")
        .setValue(ChronicleGame.Werewolf20th)
        .setDefault(currentGame === ChronicleGame.Werewolf20th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Mage: The Ascension 20th Anniversary (M20)")
        .setDescription("Classic d10 dice pools with Arete & Quintessence")
        .setValue(ChronicleGame.Mage20th)
        .setDefault(currentGame === ChronicleGame.Mage20th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Changeling: The Dreaming 20th Anniversary (C20)")
        .setDescription("Classic d10 dice pools with Nightmare dice & Glamour")
        .setValue(ChronicleGame.Changeling20th)
        .setDefault(currentGame === ChronicleGame.Changeling20th),
      new StringSelectMenuOptionBuilder()
        .setLabel("Chronicles of Darkness (CofD / VtR)")
        .setDescription("10-again rules, Rote action, and CofD mechanics")
        .setValue(ChronicleGame.Cod)
        .setDefault(currentGame === ChronicleGame.Cod),
    ]);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    selectMenu
  );
};
