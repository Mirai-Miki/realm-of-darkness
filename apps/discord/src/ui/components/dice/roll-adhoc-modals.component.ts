import {
  CheckboxGroupBuilder,
  CheckboxGroupOptionBuilder,
  LabelBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { encodeSessionCustomId } from "../../../framework";
import { RollControl } from "../../../features/dice/roll-session.definitions";
import type { Snowflake } from "@realm/common";

/**
 * Props for `createAdHocWakeModal`.
 */
export interface AdHocWakeModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Default Humanity rating */
  humanity?: number;
}

/**
 * Constructs a Discord Modal for collecting Humanity and wake options for an ad-hoc Wake check.
 *
 * @param props - Modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createAdHocWakeModal(props: AdHocWakeModalProps): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitAdHocWakeModal
      )
    )
    .setTitle("Wake for the Night (V5)");

  const humanityLabel = new LabelBuilder()
    .setLabel("Humanity (1–10)")
    .setDescription("Humanity 8+ allows rerolling failed Rouse check")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("humanity")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.humanity ?? 7))
    );

  const optionsLabel = new LabelBuilder()
    .setLabel("Wake Actions")
    .setDescription("Select optional actions to take on awakening")
    .setCheckboxGroupComponent(
      new CheckboxGroupBuilder()
        .setCustomId("wake_options")
        .setMinValues(0)
        .setMaxValues(3)
        .setRequired(false)
        .addOptions(
          new CheckboxGroupOptionBuilder()
            .setLabel("Blush of Life (1 Rouse Check)")
            .setValue("blushOfLife")
            .setDescription("Appear mortal; rerolls on failure if Humanity 8+"),
          new CheckboxGroupOptionBuilder()
            .setLabel("Heal 1 Aggravated Health (3 Rouse Checks)")
            .setValue("healAgg")
            .setDescription("Spend 3 Rouse checks to heal 1 Aggravated damage"),
          new CheckboxGroupOptionBuilder()
            .setLabel("Heal Superficial Willpower")
            .setValue("healWillpower")
            .setDescription("Heal 1 Superficial Willpower on waking")
        )
    );

  return modal.addLabelComponents(humanityLabel, optionsLabel);
}

/**
 * Props for `createAdHocFrenzyModal`.
 */
export interface AdHocFrenzyModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Target Difficulty */
  difficulty?: number;
  /** Undamaged Willpower */
  willpower?: number;
  /** Character Humanity */
  humanity?: number;
  /** Pool modifier */
  modifier?: number;
}

/**
 * Constructs a Discord Modal for collecting Frenzy parameters for an ad-hoc Frenzy check.
 *
 * @param props - Modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createAdHocFrenzyModal(
  props: AdHocFrenzyModalProps
): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitAdHocFrenzyModal
      )
    )
    .setTitle("Frenzy Resistance Check (V5)");

  const diffLabel = new LabelBuilder()
    .setLabel("Difficulty / DC (1–10)")
    .setDescription("Provocation difficulty (standard is 2 to 4)")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("difficulty")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.difficulty ?? 2))
    );

  const wpLabel = new LabelBuilder()
    .setLabel("Undamaged Willpower (1–10)")
    .setDescription("Base Willpower rating excluding damage")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("willpower")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.willpower ?? 5))
    );

  const humanityLabel = new LabelBuilder()
    .setLabel("Humanity (1–10)")
    .setDescription("Adds 1/3 Humanity (rounded down) to pool")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("humanity")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.humanity ?? 7))
    );

  const modLabel = new LabelBuilder()
    .setLabel("Dice Modifier (-10 to +10)")
    .setDescription("Optional bonus or penalty dice")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("modifier")
        .setStyle(TextInputStyle.Short)
        .setRequired(false)
        .setMaxLength(3)
        .setValue(String(props.modifier ?? 0))
    );

  return modal.addLabelComponents(diffLabel, wpLabel, humanityLabel, modLabel);
}

/**
 * Props for `createAdHocRemorseModal`.
 */
export interface AdHocRemorseModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current Humanity */
  humanity?: number;
  /** Current Stains */
  stains?: number;
}

/**
 * Constructs a Discord Modal for collecting Humanity and Stains for an ad-hoc Remorse check.
 *
 * @param props - Modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createAdHocRemorseModal(
  props: AdHocRemorseModalProps
): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitAdHocRemorseModal
      )
    )
    .setTitle("Remorse Check (V5)");

  const humanityLabel = new LabelBuilder()
    .setLabel("Current Humanity (1–10)")
    .setDescription("Character's current Humanity rating")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("humanity")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.humanity ?? 7))
    );

  const stainsLabel = new LabelBuilder()
    .setLabel("Current Stains (1–10)")
    .setDescription("Unmarked boxes = 10 - Humanity - Stains (min 1)")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("stains")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.stains ?? 1))
    );

  return modal.addLabelComponents(humanityLabel, stainsLabel);
}

/**
 * Props for `createAdHocMendModal`.
 */
export interface AdHocMendModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Blood Potency rating */
  bloodPotency?: number;
  /** Current Hunger rating */
  currentHunger?: number;
}

/**
 * Constructs a Discord Modal for collecting Blood Potency and Hunger for an ad-hoc Mend Superficial check.
 *
 * @param props - Modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createAdHocMendModal(props: AdHocMendModalProps): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitAdHocMendModal
      )
    )
    .setTitle("Mend Superficial Damage (V5)");

  const bpLabel = new LabelBuilder()
    .setLabel("Blood Potency (0–10)")
    .setDescription("BP 0–1 = 1 Superficial, BP 2–3 = 2, BP 4–5 = 3")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("bloodPotency")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(2)
        .setValue(String(props.bloodPotency ?? 1))
    );

  const hungerLabel = new LabelBuilder()
    .setLabel("Current Hunger (0–5)")
    .setDescription("Increases by 1 on failed Rouse Check")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("currentHunger")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(1)
        .setValue(String(props.currentHunger ?? 1))
    );

  return modal.addLabelComponents(bpLabel, hungerLabel);
}
