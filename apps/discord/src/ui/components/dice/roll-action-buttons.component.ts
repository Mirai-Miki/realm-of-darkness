import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import { DiceRollerType } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import { RollControl } from "../../../features/dice/roll-session.definitions";
import type { MessageActionRowComponentBuilder } from "discord.js";
import type { Snowflake } from "@realm/common";
import type { RollSessionStateData } from "../../../features/dice/roll-session.definitions";
import type { UIComponent } from "../../engine";

/**
 * Props for `RollBuilderActionsComponent`.
 */
export interface RollBuilderActionsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
  /** Whether the builder session is linked to an active character */
  hasCharacter?: boolean;
}

/**
 * Renders the `/roll` builder action controls row: splat-specific mechanic toggles,
 * the `⚙️ More Options` modal button, and optional `🗑️ Clear Pool` button (only if character attached).
 *
 * @param props - Builder actions configuration
 * @returns `ActionRowBuilder<ButtonBuilder>`
 */
export const RollBuilderActionsComponent: UIComponent<
  RollBuilderActionsProps
> = ({ handlerId, sessionId, state, hasCharacter = false }) => {
  const row = new ActionRowBuilder<ButtonBuilder>();

  if (state.rollerType === DiceRollerType.V5) {
    const surgeLabel = state.bloodSurge
      ? state.bloodSurgeReroll
        ? "🩸 Surge (2d10): ON"
        : "🩸 Blood Surge: ON"
      : state.bloodSurgeReroll
        ? "🩸 Blood Surge (2d10)"
        : "🩸 Blood Surge";
    const rouseLabel = state.rouseCheck
      ? state.rouseCheckReroll
        ? "🔥 Rouse (2d10): ON"
        : "🔥 Rouse: ON"
      : state.rouseCheckReroll
        ? "🔥 Rouse Check (2d10)"
        : "🔥 Rouse Check";

    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.ToggleBloodSurge
          )
        )
        .setLabel(surgeLabel)
        .setStyle(
          state.bloodSurge ? ButtonStyle.Danger : ButtonStyle.Secondary
        ),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.ToggleRouseCheck
          )
        )
        .setLabel(rouseLabel)
        .setStyle(state.rouseCheck ? ButtonStyle.Danger : ButtonStyle.Secondary)
    );
  } else if (state.rollerType === DiceRollerType.W5) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption1)
        )
        .setLabel(state.bloodSurge ? "🐺 Crinos (+4): ON" : "🐺 Crinos (+4)")
        .setStyle(
          state.bloodSurge ? ButtonStyle.Primary : ButtonStyle.Secondary
        ),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption2)
        )
        .setLabel(`🔥 Rite Part. (+${state.trainedParticipants})`)
        .setStyle(
          state.trainedParticipants > 0
            ? ButtonStyle.Primary
            : ButtonStyle.Secondary
        )
    );
  } else if (state.rollerType === DiceRollerType.H5) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption1)
        )
        .setLabel(
          state.bloodSurge
            ? `🎯 Desperation (${state.secondaryDice}): ON`
            : "🎯 Desperation: OFF"
        )
        .setStyle(
          state.bloodSurge ? ButtonStyle.Primary : ButtonStyle.Secondary
        )
    );
  } else if (state.rollerType === DiceRollerType.Wod20) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption1)
        )
        .setLabel(state.specialty ? "⭐ Specialty: ON" : "⭐ Specialty")
        .setStyle(
          state.specialty ? ButtonStyle.Primary : ButtonStyle.Secondary
        ),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption2)
        )
        .setLabel(
          state.willpowerAutoSuccess
            ? "🧠 Auto-Willpower: ON"
            : "🧠 Auto-Willpower"
        )
        .setStyle(
          state.willpowerAutoSuccess
            ? ButtonStyle.Primary
            : ButtonStyle.Secondary
        )
    );
  } else if (state.rollerType === DiceRollerType.Cod) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption1)
        )
        .setLabel(state.roteAction ? "🔄 Rote: ON" : "🔄 Rote Action")
        .setStyle(
          state.roteAction ? ButtonStyle.Primary : ButtonStyle.Secondary
        ),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(handlerId, sessionId, RollControl.ToggleOption2)
        )
        .setLabel(`💥 ${state.explodeThreshold}-Again`)
        .setStyle(
          state.explodeThreshold !== 10
            ? ButtonStyle.Primary
            : ButtonStyle.Secondary
        )
    );
  }

  const moreOptionsBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        RollControl.OpenMoreOptionsModal
      )
    )
    .setLabel("⚙️ More Options")
    .setStyle(ButtonStyle.Secondary);

  row.addComponents(moreOptionsBtn);

  if (hasCharacter) {
    const clearBtn = new ButtonBuilder()
      .setCustomId(
        encodeSessionCustomId(handlerId, sessionId, RollControl.ClearPool)
      )
      .setLabel("🗑️ Clear Pool")
      .setStyle(ButtonStyle.Secondary);
    row.addComponents(clearBtn);
  }

  return row;
};

/**
 * Props for `RollSubmitButtonComponent`.
 */
export interface RollSubmitButtonProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
  /** Effective dice pool count */
  effectivePool: number;
}

/**
 * Renders the prominent standalone `Roll Pool` action button row at the bottom of the builder.
 *
 * @param props - Submit button configuration
 * @returns `ActionRowBuilder<ButtonBuilder>`
 */
export const RollSubmitButtonComponent: UIComponent<RollSubmitButtonProps> = ({
  handlerId,
  sessionId,
  state,
  effectivePool,
}) => {
  const rollBtn = new ButtonBuilder()
    .setCustomId(
      encodeSessionCustomId(handlerId, sessionId, RollControl.ExecuteRoll)
    )
    .setLabel(
      state.rollerType === DiceRollerType.General
        ? `🎲 Roll ${effectivePool}d${state.generalSides}`
        : `🎲 Roll Pool (${effectivePool}d10)`
    )
    .setStyle(ButtonStyle.Success);

  return new ActionRowBuilder<ButtonBuilder>().addComponents(rollBtn);
};

/**
 * Props for `RollPostActionsComponent`.
 */
export interface RollPostActionsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
}

/**
 * Renders interactive post-roll action buttons (Willpower Reroll, Select Reroll,
 * Rage Reroll, Brutal Gain +4, Overreach vs Despair) and selective reroll select menu.
 *
 * @param props - Post-roll actions configuration
 * @returns `ActionRowBuilder<MessageActionRowComponentBuilder>[] | null`
 */
export const RollPostActionsComponent: UIComponent<RollPostActionsProps> = ({
  handlerId,
  sessionId,
  state,
}) => {
  const buttons: ButtonBuilder[] = [];

  if (state.canWillpowerReroll) {
    const rerollCount = state.rerollCount ?? 0;
    const hasReachedLimit = rerollCount >= 3;
    const normalDice = state.lastNormalDice ?? [];
    const normalDiceCount = normalDice.length;

    // Quick reroll is disabled if 3 rerolls already made, OR if there are only hunger dice (0 normal dice).
    const isQuickRerollDisabled = hasReachedLimit || normalDiceCount === 0;
    const isSelectRerollDisabled = hasReachedLimit;

    buttons.push(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.WillpowerReroll
          )
        )
        .setLabel("Willpower Reroll")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(isQuickRerollDisabled),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.SelectRerollToggle
          )
        )
        .setLabel(
          state.showSelectRerollMenu ? "Close Select Reroll" : "Select Reroll"
        )
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(isSelectRerollDisabled)
    );
  }

  if (state.canRageWillpowerReroll) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.RageWillpowerReroll
          )
        )
        .setLabel("Reroll Failed Rage (3–5)")
        .setStyle(ButtonStyle.Secondary)
    );
  }

  if (state.canBrutalGain) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.ApplyBrutalGain
          )
        )
        .setLabel("Brutal Gain (+4 Successes)")
        .setStyle(ButtonStyle.Secondary)
    );
  }

  if (state.canChooseFate) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.ResolveOverreach
          )
        )
        .setLabel("Overreach (Success, +1 Danger)")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.ResolveDespair
          )
        )
        .setLabel("Enter Despair (Fail Roll)")
        .setStyle(ButtonStyle.Secondary)
    );
  }

  if (buttons.length === 0) {
    return null;
  }

  const rows: ActionRowBuilder<MessageActionRowComponentBuilder>[] = [
    new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
      ...buttons
    ),
  ];

  if (
    state.showSelectRerollMenu &&
    state.canWillpowerReroll &&
    (state.rerollCount ?? 0) < 3
  ) {
    const selectOptions: StringSelectMenuOptionBuilder[] = [];

    // 1. Normal dice: map with original index, sort ascending 1 to 10
    const normalDice = (state.lastNormalDice ?? []).map((val, idx) => ({
      type: "normal" as const,
      idx,
      val,
    }));
    normalDice.sort((a, b) => a.val - b.val);

    for (const d of normalDice) {
      selectOptions.push(
        new StringSelectMenuOptionBuilder()
          .setLabel(`Die #${d.idx + 1}: [${d.val}]`)
          .setDescription(d.val >= 6 ? "Success" : "Failed")
          .setValue(`normal:${d.idx}:${d.val}`)
          .setEmoji(d.val >= 6 ? "✨" : "⚪")
      );
    }

    // 2. Hunger / Secondary dice: map with original index, sort ascending 1 to 10
    const secondaryDice = (state.lastSecondaryDice ?? []).map((val, idx) => ({
      type: "secondary" as const,
      idx,
      val,
    }));
    secondaryDice.sort((a, b) => a.val - b.val);

    for (const d of secondaryDice) {
      selectOptions.push(
        new StringSelectMenuOptionBuilder()
          .setLabel(`🩸 Hunger Die #${d.idx + 1}: [${d.val}] (⚠️ Hunger)`)
          .setDescription("⚠️ Hunger die — restricted reroll!")
          .setValue(`secondary:${d.idx}:${d.val}`)
          .setEmoji("🩸")
      );
    }

    // Discord allows maximum 25 options per select menu
    const cappedOptions = selectOptions.slice(0, 25);
    if (cappedOptions.length > 0) {
      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            RollControl.SelectRerollMenu
          )
        )
        .setPlaceholder("Select dice to reroll (up to 3)...")
        .setMinValues(1)
        .setMaxValues(Math.min(cappedOptions.length, 3))
        .addOptions(cappedOptions);

      rows.push(
        new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
          selectMenu
        )
      );
    }
  }

  return rows;
};
