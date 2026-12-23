import {
  ChannelSelectMenuBuilder,
  ChannelType,
  CheckboxBuilder,
  CheckboxGroupBuilder,
  CheckboxGroupOptionBuilder,
  FileUploadBuilder,
  LabelBuilder,
  ModalBuilder,
  RadioGroupBuilder,
  RadioGroupOptionBuilder,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";

/**
 * Example 1: Full Discord Components V2 Character Creation Modal.
 *
 * Demonstrates a Modal using LabelBuilder to wrap modern form controls:
 * - TextDisplay (informational markdown inside modal)
 * - TextInput inside Label
 * - RadioGroup inside Label (single-select)
 * - CheckboxGroup inside Label (multi-select)
 * - Standalone Checkbox inside Label (boolean toggle)
 * - FileUpload inside Label (attachment upload)
 */
export function buildCharacterCreationModal(): ModalBuilder {
  return new ModalBuilder()
    .setCustomId("modal:character_create")
    .setTitle("Create Kindred Character")

    // 1. Informational text display directly at top of modal
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "Please provide character details below. All marked fields are mandatory."
      )
    )

    // 2. Short Text Input wrapped in Label
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Character Name")
        .setDescription("Full name or street alias (max 50 chars)")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("field:character_name")
            .setStyle(TextInputStyle.Short)
            .setMinLength(2)
            .setMaxLength(50)
            .setPlaceholder("e.g. Julian Kane")
            .setRequired(true)
        )
    )

    // 3. Paragraph Text Input wrapped in Label
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Character Concept & Ambition")
        .setDescription("Brief background and current personal goal")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("field:concept")
            .setStyle(TextInputStyle.Paragraph)
            .setMinLength(10)
            .setMaxLength(1000)
            .setPlaceholder("A disgraced surgeon seeking redemption...")
            .setRequired(true)
        )
    )

    // 4. Radio Group (Single Choice from 2-10 options)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Starting Generation")
        .setDescription("Select generation tier")
        .setRadioGroupComponent(
          new RadioGroupBuilder()
            .setCustomId("field:generation")
            .setRequired(true)
            .addOptions(
              new RadioGroupOptionBuilder()
                .setLabel("11th Generation")
                .setValue("11")
                .setDescription("Maximum Blood Potency 3"),
              new RadioGroupOptionBuilder()
                .setLabel("12th Generation (Ancilla)")
                .setValue("12")
                .setDescription("Maximum Blood Potency 2"),
              new RadioGroupOptionBuilder()
                .setLabel("13th Generation (Neonate)")
                .setValue("13")
                .setDescription("Maximum Blood Potency 1")
                .setDefault(true)
            )
        )
    )

    // 5. Checkbox Group (Multi Choice from 1-10 options)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Starting Flaws")
        .setDescription("Select 1 to 2 starting flaws")
        .setCheckboxGroupComponent(
          new CheckboxGroupBuilder()
            .setCustomId("field:flaws")
            .setMinValues(1)
            .setMaxValues(2)
            .setRequired(true)
            .addOptions(
              new CheckboxGroupOptionBuilder()
                .setLabel("Dark Secret")
                .setValue("flaw:dark_secret")
                .setDescription("A mortal authority is investigating you"),
              new CheckboxGroupOptionBuilder()
                .setLabel("Folkloric Bane")
                .setValue("flaw:folkloric_bane")
                .setDescription("Garlic, holy water, or wooden stakes"),
              new CheckboxGroupOptionBuilder()
                .setLabel("Prestation Debt")
                .setValue("flaw:debt")
                .setDescription("You owe a major boon to the Primogen")
            )
        )
    )

    // 6. Standalone Checkbox (Boolean toggle)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Make Sheet Public")
        .setDescription("Allow other players in the chronicle to inspect your sheet")
        .setCheckboxComponent(
          new CheckboxBuilder()
            .setCustomId("field:is_public")
            .setDefault(true)
        )
    )

    // 7. File Upload inside modal
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Portrait Upload")
        .setDescription("Attach an image file for your character token/avatar")
        .setFileUploadComponent(
          new FileUploadBuilder()
            .setCustomId("field:avatar_upload")
            .setMinValues(0)
            .setMaxValues(1)
            .setRequired(false)
        )
    );
}

/**
 * Example 2: Channel Lockdown / Configuration Modal with ChannelSelect.
 */
export function buildChannelConfigModal(): ModalBuilder {
  return new ModalBuilder()
    .setCustomId("modal:channel_config")
    .setTitle("Assign Chronicle Channel")
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Designated IC Channel")
        .setDescription("Select the primary in-character roleplay channel")
        .setChannelSelectMenuComponent(
          new ChannelSelectMenuBuilder()
            .setCustomId("field:ic_channel")
            .setChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    );
}
