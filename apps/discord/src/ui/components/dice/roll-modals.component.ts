import {
  ActionRowBuilder,
  CheckboxGroupBuilder,
  CheckboxGroupOptionBuilder,
  LabelBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { encodeSessionCustomId } from "../../../framework";
import { RollControl } from "../../../features/dice/roll-session.definitions";
import type { ModalActionRowComponentBuilder } from "discord.js";
import { DiceRollerType, type Snowflake } from "@realm/common";

export * from "./roll-adhoc-modals.component";

/**
 * Props for `createRollModifierModal`.
 */
export interface RollModifierModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current dice roller type (defaults to V5) */
  rollerType?: DiceRollerType;
  /** Current modifier value */
  modifier: number;
  /** Current roll comment / note */
  comment: string;
  /** Whether Blood Surge Rouse rolls 2d10 take highest (V5 only) */
  bloodSurgeReroll?: boolean;
  /** Whether Discipline Rouse rolls 2d10 take highest (V5 only) */
  rouseCheckReroll?: boolean;
  /** Optional Nightmare dice for Changeling 20th */
  nightmareDice?: number;
}

/**
 * Constructs a Discord Modal for setting a custom dice pool modifier, note, and edition-specific options.
 *
 * @param props - Modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createRollModifierModal(
  props: RollModifierModalProps
): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitMoreOptionsModal
      )
    )
    .setTitle("Roll Options & Modifier");

  const commentLabel = new LabelBuilder()
    .setLabel("Roll Comment / Action Note")
    .setDescription("Optional note displayed with roll results (max 120 chars)")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("comment")
        .setStyle(TextInputStyle.Short)
        .setRequired(false)
        .setMaxLength(120)
        .setValue(props.comment)
    );

  const modifierLabel = new LabelBuilder()
    .setLabel("Dice Pool Modifier")
    .setDescription("Modifier (-20 to +20) added to total dice pool")
    .setTextInputComponent(
      new TextInputBuilder()
        .setCustomId("modifier")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(4)
        .setValue(String(props.modifier))
    );

  const labels: LabelBuilder[] = [commentLabel, modifierLabel];
  const rollerType = props.rollerType ?? DiceRollerType.V5;

  // V5: Additional Rouse check options
  if (rollerType === DiceRollerType.V5) {
    const additionalOptionsLabel = new LabelBuilder()
      .setLabel("Additional Rouse Options")
      .setDescription("Select optional Rouse mechanics to enable")
      .setCheckboxGroupComponent(
        new CheckboxGroupBuilder()
          .setCustomId("additional_options")
          .setMinValues(0)
          .setMaxValues(2)
          .setRequired(false)
          .addOptions(
            new CheckboxGroupOptionBuilder()
              .setLabel("Double Blood Surge Die (2d10)")
              .setValue("surge_double")
              .setDescription(
                "Roll 2d10 and take highest on Blood Surge Rouse Check"
              )
              .setDefault(Boolean(props.bloodSurgeReroll)),
            new CheckboxGroupOptionBuilder()
              .setLabel("Double Discipline Rouse Die (2d10)")
              .setValue("discipline_double")
              .setDescription(
                "Roll 2d10 and take highest on Discipline Rouse Check"
              )
              .setDefault(Boolean(props.rouseCheckReroll))
          )
      );
    labels.push(additionalOptionsLabel);
  } else if (rollerType === DiceRollerType.Wod20) {
    // WoD20: Changeling 20th Nightmare dice
    const nightmareDiceLabel = new LabelBuilder()
      .setLabel("Nightmare Dice (Changeling 20th)")
      .setDescription(
        "Number of dice in pool converted to Nightmare dice (0–10)"
      )
      .setTextInputComponent(
        new TextInputBuilder()
          .setCustomId("nightmare_dice")
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setMaxLength(2)
          .setValue(String(props.nightmareDice ?? 0))
      );
    labels.push(nightmareDiceLabel);
  }

  return modal.addLabelComponents(...labels);
}

/**
 * Props for `createGeneralDiceModal`.
 */
export interface GeneralDiceModalProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Default number of dice */
  count?: number;
  /** Default die sides */
  sides?: number;
  /** Default flat modifier */
  modifier?: number;
}

/**
 * Constructs a Discord Modal for rolling arbitrary polyhedral dice (`XdY + Modifier`).
 *
 * @param props - General dice modal configuration
 * @returns Configured `ModalBuilder`
 */
export function createGeneralDiceModal(
  props: GeneralDiceModalProps
): ModalBuilder {
  const countInput = new TextInputBuilder()
    .setCustomId("count")
    .setLabel("Number of Dice (1-100)")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(3)
    .setValue(String(props.count ?? 1));

  const sidesInput = new TextInputBuilder()
    .setCustomId("sides")
    .setLabel("Sides per Die (2-1000, e.g. 6, 10, 20, 100)")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(4)
    .setValue(String(props.sides ?? 20));

  const modifierInput = new TextInputBuilder()
    .setCustomId("modifier")
    .setLabel("Flat Sum Modifier (-1000 to +1000)")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(5)
    .setValue(String(props.modifier ?? 0));

  return new ModalBuilder()
    .setCustomId(
      encodeSessionCustomId(
        props.handlerId,
        props.sessionId,
        RollControl.SubmitGeneralDiceModal
      )
    )
    .setTitle("General Dice Roller (XdY)")
    .addComponents(
      new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
        countInput
      ),
      new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
        sidesInput
      ),
      new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
        modifierInput
      )
    );
}
