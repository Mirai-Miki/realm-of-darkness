import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  FileBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from "discord.js";

/**
 * Example 1: Full Discord Components V2 Message Card.
 *
 * Demonstrates a Container grouping Sections, Separators, Text Displays,
 * Media Galleries, and Action Rows.
 */
export function buildVampireProfileCard(): ContainerBuilder {
  // 1. Action Buttons inside an ActionRow
  const actionRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("action:feed")
      .setLabel("Hunt & Feed")
      .setStyle(ButtonStyle.Danger)
      .setEmoji({ name: "🩸" }),
    new ButtonBuilder()
      .setCustomId("action:rouse")
      .setLabel("Rouse Check")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("View Lore")
      .setURL("https://codex.realmofdarkness.app")
  );

  // 2. Section with Thumbnail Accessory (Accessory is required for SectionBuilder)
  const headerSection = new SectionBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "## Lucian Cross\n*Clan Ventrue • Ancilla • 11th Gen*"
      )
    )
    .setThumbnailAccessory(
      new ThumbnailBuilder()
        .setURL("https://cdn.example.com/portraits/lucian.png")
        .setDescription("Lucian Cross portrait")
    );

  // 3. Section with Button Accessory
  const rouseSection = new SectionBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "**Hunger Rating**: 2 / 5\nBlood surge available."
      )
    )
    .setButtonAccessory(
      new ButtonBuilder()
        .setCustomId("action:rouse_check")
        .setLabel("Rouse Check")
        .setStyle(ButtonStyle.Danger)
    );

  // 4. Container assembling all components
  return new ContainerBuilder()
    .setAccentColor(0x8a0303) // Deep crimson accent
    .setSpoiler(false)
    .addSectionComponents(headerSection)
    .addSeparatorComponents(
      new SeparatorBuilder()
        .setDivider(true)
        .setSpacing(SeparatorSpacingSize.Large)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "### Current Status\n- **Health**: 6 / 6 (Unharmed)\n- **Willpower**: 5 / 7 (Superficial: 2)"
      )
    )
    .addSectionComponents(rouseSection)
    .addSeparatorComponents(
      new SeparatorBuilder()
        .setDivider(false)
        .setSpacing(SeparatorSpacingSize.Small)
    )
    .addActionRowComponents(actionRow);
}

/**
 * Example 2: Media Gallery & File Component.
 */
export function buildMediaAndFileCard(): ContainerBuilder {
  // Gallery with multiple items
  const gallery = new MediaGalleryBuilder().addItems(
    new MediaGalleryItemBuilder()
      .setURL("https://cdn.example.com/gallery/haven1.webp")
      .setDescription("Haven exterior")
      .setSpoiler(false),
    new MediaGalleryItemBuilder()
      .setURL("https://cdn.example.com/gallery/haven2.webp")
      .setDescription("Underground sanctuary")
      .setSpoiler(true)
  );

  // Downloadable file referencing attachment in payload
  const fileComponent = new FileBuilder()
    .setURL("attachment://character-export.json")
    .setSpoiler(false);

  return new ContainerBuilder()
    .setAccentColor(0x2c3e50)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("### Haven Dossier & Exports")
    )
    .addMediaGalleryComponents(gallery)
    .addFileComponents(fileComponent);
}

/**
 * Example 3: String Select Menu inside ActionRow.
 */
export function buildDisciplineSelectRow(): ActionRowBuilder<StringSelectMenuBuilder> {
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("select:discipline_power")
      .setPlaceholder("Activate a Discipline power...")
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel("Corpus Impenetrabilis")
          .setValue("fortitude_corpus")
          .setDescription("Level 3 Fortitude power")
          .setEmoji({ name: "🛡️" }),
        new StringSelectMenuOptionBuilder()
          .setLabel("Mesmerize")
          .setValue("dominate_mesmerize")
          .setDescription("Level 2 Dominate power")
          .setEmoji({ name: "👁️" })
      )
  );
}
