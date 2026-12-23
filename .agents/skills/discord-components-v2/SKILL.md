---
name: discord-components-v2
description: Comprehensive reference and guide for Discord Components V2 specification and official discord.js builders. Use this skill when designing or authoring Discord messages, modals, UI components, and ScreenRecipes in apps/discord.
---

# Discord Components V2 & Discord.js Builders Reference

This skill guides the construction of modern Discord messages and modals using the **Discord Components V2** specification and official **`discord.js` v14/v15 builders**. It bridges raw Discord API specifications with `@realm/discord`'s `RenderEngine` and `UIComponent` standards.

For complete, copy-pasteable reference implementations, see:
- [Message Components Example](file:///f:/Documents/programming/realm-of-darkness/.agents/skills/discord-components-v2/examples/message-components.example.ts)
- [Modal Components Example](file:///f:/Documents/programming/realm-of-darkness/.agents/skills/discord-components-v2/examples/modal-components.example.ts)

---

## 1. Discord Components V2 Foundations

Discord Components V2 replaces legacy messages and embed structures:
- **Flag Required**: Messages must specify message flag `1 << 15` (`32768` / `MessageFlags.IsComponentsV2`).
- **Embeds & Content Obsolete**: Replaced entirely by `TextDisplayBuilder` and `ContainerBuilder`.
- **Component Limit**: Messages support up to **40 total components** (expanded from legacy 5 ActionRows).
- **Attachments**: Attached assets must be explicitly exposed using `FileBuilder` or `MediaGalleryBuilder`.
- **Modals Rebuilt**: Inputs are wrapped in `LabelBuilder` (Type 18) instead of legacy `ActionRowBuilder`. Modals now support `TextDisplay`, `RadioGroup`, `CheckboxGroup`, `Checkbox`, `FileUpload`, and select menus.

---

## 2. Complete Component & Builder Mapping

| Type ID | Discord Type Name | Official discord.js Builder | Context | Description & Constraints |
|:---:|:---|:---|:---:|:---|
| `1` | `ActionRow` | `ActionRowBuilder<T>` | Message | Contains up to 5 `ButtonBuilder`s or 1 Select Menu builder. |
| `2` | `Button` | `ButtonBuilder` | Message | Clickable button (`Primary`, `Secondary`, `Success`, `Danger`, `Link`, `Premium`). |
| `3` | `StringSelect` | `StringSelectMenuBuilder` | Message, Modal | Dropdown menu picking from defined string options (up to 25 options). |
| `4` | `TextInput` | `TextInputBuilder` | Modal Only | Freeform text entry (`Short` or `Paragraph`). Must be wrapped in `LabelBuilder`. |
| `5` | `UserSelect` | `UserSelectMenuBuilder` | Message, Modal | Autopopulated user/member picker dropdown. |
| `6` | `RoleSelect` | `RoleSelectMenuBuilder` | Message, Modal | Autopopulated guild role picker dropdown. |
| `7` | `MentionableSelect` | `MentionableSelectMenuBuilder` | Message, Modal | Autopopulated user + role picker dropdown. |
| `8` | `ChannelSelect` | `ChannelSelectMenuBuilder` | Message, Modal | Autopopulated guild channel picker dropdown (filterable by `channel_types`). |
| `9` | `Section` | `SectionBuilder` | Message | Text with an accessory (`ThumbnailBuilder` or `ButtonBuilder`). **Accessory is mandatory!** |
| `10` | `TextDisplay` | `TextDisplayBuilder` | Message, Modal | Standalone or nested Markdown text block. |
| `11` | `Thumbnail` | `ThumbnailBuilder` | Message | Visual image thumbnail used **only** as an accessory inside `SectionBuilder`. |
| `12` | `MediaGallery` | `MediaGalleryBuilder` | Message | Grid gallery of 1 to 10 visual media items (`MediaGalleryItemBuilder`). |
| `13` | `File` | `FileBuilder` | Message | Attached downloadable file widget referencing `attachment://<filename>`. |
| `14` | `Separator` | `SeparatorBuilder` | Message | Vertical spacing and optional divider line between content blocks. |
| `17` | `Container` | `ContainerBuilder` | Message | Card/embed replacement grouping nested components with an optional `accent_color`. |
| `18` | `Label` | `LabelBuilder` | Modal Only | Replaces ActionRow in modals; pairs a label & description with a form input. |
| `19` | `FileUpload` | `FileUploadBuilder` | Modal Only | Interactive file upload widget inside modals (1–10 files). |
| `21` | `RadioGroup` | `RadioGroupBuilder` | Modal Only | Single-select radio choice group (2–10 `RadioGroupOptionBuilder`s). |
| `22` | `CheckboxGroup` | `CheckboxGroupBuilder` | Modal Only | Multi-select checkbox group (1–10 `CheckboxGroupOptionBuilder`s). |
| `23` | `Checkbox` | `CheckboxBuilder` | Modal Only | Single standalone yes/no toggle checkbox. |

---

## 3. Builder API Quick Reference

### 3.1 Message Builders
- **`ContainerBuilder`**:
  - `.setAccentColor(0xRRGGBB)`: Left border accent color.
  - `.setSpoiler(boolean)`: Blurs container until clicked.
  - `.addTextDisplayComponents(...)`, `.addSectionComponents(...)`, `.addActionRowComponents(...)`, `.addSeparatorComponents(...)`, `.addMediaGalleryComponents(...)`, `.addFileComponents(...)`.
- **`SectionBuilder`**:
  - > [!CRITICAL]
    > Discord API **rejects** any `SectionBuilder` lacking an accessory. Use standalone `TextDisplayBuilder` if no accessory is needed.
  - `.addTextDisplayComponents(...TextDisplayBuilder)` (1–3 items).
  - `.setThumbnailAccessory(ThumbnailBuilder)` or `.setButtonAccessory(ButtonBuilder)`.
- **`TextDisplayBuilder`**: `.setContent(markdownString)`.
- **`SeparatorBuilder`**:
  - `.setDivider(boolean)`: Renders horizontal dividing line.
  - `.setSpacing(SeparatorSpacingSize.Small | SeparatorSpacingSize.Large)`.
- **`MediaGalleryBuilder`**: `.addItems(...MediaGalleryItemBuilder)` (1–10 items).
- **`FileBuilder`**: `.setURL("attachment://filename.ext")`, `.setSpoiler(boolean)`.
- **`ButtonBuilder`**:
  - `.setCustomId(id)` (required for styles 1–4).
  - `.setStyle(ButtonStyle.Primary | Secondary | Success | Danger | Link | Premium)`.
  - `.setLabel(text)`, `.setEmoji(emoji)`, `.setDisabled(boolean)`.
  - `.setURL(url)` (Style 5 / Link only; no customId).
- **`StringSelectMenuBuilder`**:
  - `.setCustomId(id)`, `.setPlaceholder(text)`, `.setMinValues(min)`, `.setMaxValues(max)`.
  - `.addOptions(...StringSelectMenuOptionBuilder)`.

*(See [message-components.example.ts](file:///f:/Documents/programming/realm-of-darkness/.agents/skills/discord-components-v2/examples/message-components.example.ts) for fully working cards, sections, and galleries).*

### 3.2 Modal Builders (V2 Architecture)
- **`ModalBuilder`**:
  - `.setCustomId(id)`, `.setTitle(title)`.
  - `.addTextDisplayComponents(...)`: Top/inline informational markdown blocks.
  - `.addLabelComponents(...LabelBuilder)`: Wraps all form control inputs.
- **`LabelBuilder`**:
  - `.setLabel(text)` (max 45 chars), `.setDescription(text)` (max 100 chars).
  - Input setter methods (one per label):
    - `.setTextInputComponent(TextInputBuilder)`
    - `.setRadioGroupComponent(RadioGroupBuilder)`
    - `.setCheckboxGroupComponent(CheckboxGroupBuilder)`
    - `.setCheckboxComponent(CheckboxBuilder)`
    - `.setFileUploadComponent(FileUploadBuilder)`
    - `.setStringSelectMenuComponent(StringSelectMenuBuilder)` (or User/Role/Channel/Mentionable select).
- **`RadioGroupBuilder`**: Single-select from 2–10 `RadioGroupOptionBuilder`s.
- **`CheckboxGroupBuilder`**: Multi-select from 1–10 `CheckboxGroupOptionBuilder`s (`setMinValues`, `setMaxValues`).
- **`CheckboxBuilder`**: Standalone boolean toggle (`setDefault(boolean)`).
- **`FileUploadBuilder`**: In-modal attachment picker (`setMinValues`, `setMaxValues`, `setRequired`).

*(See [modal-components.example.ts](file:///f:/Documents/programming/realm-of-darkness/.agents/skills/discord-components-v2/examples/modal-components.example.ts) for full form implementations).*

---

## 4. Integration with `@realm/discord` UI Engine

Follow the architectural boundaries enforced in `apps/discord`:

1. **ScreenRecipes Never Call Builders Directly**:
   - `ScreenRecipe` files (`*.recipes.ts`) compose high-level `UIComponent` functions.
   - All builder instantiation belongs strictly in `apps/discord/src/ui/components/`.

2. **Common Primitives Already Built**:
   Check `src/ui/components/common/` before authoring new builders:
   - `TextBlockComponent({ content })` ➔ `TextDisplayBuilder`
   - `DividerComponent({ size })` ➔ `SeparatorBuilder`
   - `SectionComponent({ content, thumbnailUrl })` ➔ `SectionBuilder` (falls back to `TextDisplayBuilder` if no URL)
   - `CardComponent({ accentColor, body })` ➔ `ContainerBuilder`
   - `ConfirmationBarComponent({ handlerId, sessionId, ... })` ➔ `ActionRowBuilder<ButtonBuilder>`
   - `BackButtonComponent({ handlerId, sessionId, ... })` ➔ `ActionRowBuilder<ButtonBuilder>`

3. **Session Custom ID Encoding**:
   Always encode `customId` using:
   ```typescript
   import { encodeSessionCustomId } from "@/common/interaction-custom-id.utility";

   const customId = encodeSessionCustomId(handlerId, sessionId, MyFeatureControl.Confirm);
   ```

4. **Delivery Flags in RenderEngine**:
   - The engine automatically attaches message flag `1 << 15` (`IS_COMPONENTS_V2`) when dispatching normalized payloads.
   - All modal recipes return `{ kind: "modal", modal: ModalBuilder }`.

---

## 5. Components V2 Golden Rules & Checklist

- [ ] **No Raw Discord JSON**: Always construct using official `discord.js` builder classes.
- [ ] **Section Requires Accessory**: Never instantiate `SectionBuilder` without either `setThumbnailAccessory` or `setButtonAccessory`.
- [ ] **Modal Inputs Inside Labels**: Always wrap `TextInputBuilder`, `SelectMenuBuilder`, `RadioGroupBuilder`, and `CheckboxBuilder` inside `LabelBuilder`.
- [ ] **No Modals with Disabled Components**: Discord rejects modal payloads containing `disabled: true` elements.
- [ ] **40 Component Limit**: Ensure total components across containers, action rows, and text displays stay under 40 per message.
- [ ] **Custom ID Limit**: Keep `custom_id` strings within 100 characters (handled automatically by `encodeSessionCustomId`).
