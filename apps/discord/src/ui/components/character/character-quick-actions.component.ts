import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import { Splat } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import {
  CharacterControl,
  CharacterHealthAction,
  CharacterQuickAction,
  CharacterSplatTrackerAction,
  CharacterWillpowerAction,
} from "../../../features/character/character-session.definitions";
import type { CharacterData, Snowflake } from "@realm/common";
import type { UIComponent } from "../../engine";

const FIFTH_EDITION_SPLATS: readonly Splat[] = [
  Splat.Vampire5th,
  Splat.Werewolf5th,
  Splat.Hunter5th,
  Splat.Human5th,
  Splat.Ghoul5th,
];

/**
 * Props for `CharacterQuickActionsComponent` and dedicated tracker menus.
 */
export interface CharacterQuickActionsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Full authoritative character record from repository */
  character: CharacterData;
}

/**
 * Renders the dedicated Health Tracker select menu (Row 2 of the Trackers tab).
 *
 * @param props - Health menu configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const CharacterHealthMenuComponent: UIComponent<
  CharacterQuickActionsProps
> = ({ handlerId, sessionId, character }) => {
  const is5th = FIFTH_EDITION_SPLATS.includes(character.splat);
  const options: StringSelectMenuOptionBuilder[] = [];

  if (is5th) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Superficial Health Damage")
        .setDescription("Adds 1 superficial health damage (halved / overflows)")
        .setValue(CharacterHealthAction.TakeSuperficial)
        .setEmoji("💛"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Superficial Health Damage")
        .setDescription("Clears 1 superficial health damage box")
        .setValue(CharacterHealthAction.HealSuperficial)
        .setEmoji("💚"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Aggravated Health Damage")
        .setDescription("Adds 1 aggravated health damage box")
        .setValue(CharacterHealthAction.TakeAggravated)
        .setEmoji("❤️"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Aggravated Health Damage")
        .setDescription("Clears 1 aggravated health damage box")
        .setValue(CharacterHealthAction.HealAggravated)
        .setEmoji("✨")
    );
  } else {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Bashing Damage")
        .setDescription("Adds 1 bashing damage box")
        .setValue(CharacterHealthAction.TakeBashing)
        .setEmoji("💛"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Bashing Damage")
        .setDescription("Clears 1 bashing damage box")
        .setValue(CharacterHealthAction.HealBashing)
        .setEmoji("💚"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Lethal Damage")
        .setDescription("Adds 1 lethal damage box")
        .setValue(CharacterHealthAction.TakeLethal)
        .setEmoji("❤️"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Lethal Damage")
        .setDescription("Clears 1 lethal damage box")
        .setValue(CharacterHealthAction.HealLethal)
        .setEmoji("🩹"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Aggravated Damage")
        .setDescription("Adds 1 aggravated damage box")
        .setValue(CharacterHealthAction.TakeAggravated)
        .setEmoji("💜"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Aggravated Damage")
        .setDescription("Clears 1 aggravated damage box")
        .setValue(CharacterHealthAction.HealAggravated)
        .setEmoji("✨")
    );
  }

  options.push(
    new StringSelectMenuOptionBuilder()
      .setLabel("Set Max Health & Willpower Totals (Modal)")
      .setDescription("Configure maximum Health and Willpower boxes")
      .setValue(CharacterHealthAction.OpenTotalsModal)
      .setEmoji("⚙️")
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        CharacterControl.HealthTrackerMenu
      )
    )
    .setPlaceholder("❤️ Health Tracker — Damage, Heal & Totals...")
    .addOptions(options);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
};

/**
 * Renders the dedicated Willpower Tracker select menu (Row 3 of the Trackers tab).
 *
 * @param props - Willpower menu configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const CharacterWillpowerMenuComponent: UIComponent<
  CharacterQuickActionsProps
> = ({ handlerId, sessionId, character }) => {
  const is5th = FIFTH_EDITION_SPLATS.includes(character.splat);
  const options: StringSelectMenuOptionBuilder[] = [];

  if (is5th) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Spend / Take 1 Superficial Willpower")
        .setDescription("Marks 1 superficial willpower box (e.g. reroll)")
        .setValue(CharacterWillpowerAction.TakeSuperficial)
        .setEmoji("🧠"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Restore / Heal 1 Superficial Willpower")
        .setDescription("Clears 1 superficial willpower damage box")
        .setValue(CharacterWillpowerAction.HealSuperficial)
        .setEmoji("💚"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Take 1 Aggravated Willpower Damage")
        .setDescription("Marks 1 aggravated willpower damage box")
        .setValue(CharacterWillpowerAction.TakeAggravated)
        .setEmoji("❤️"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Heal 1 Aggravated Willpower Damage")
        .setDescription("Clears 1 aggravated willpower damage box")
        .setValue(CharacterWillpowerAction.HealAggravated)
        .setEmoji("✨")
    );
  } else {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Spend 1 Temporary Willpower")
        .setDescription("Spends 1 point of temporary Willpower")
        .setValue(CharacterWillpowerAction.SpendTemporary)
        .setEmoji("🧠"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Restore 1 Temporary Willpower")
        .setDescription("Restores 1 point of temporary Willpower")
        .setValue(CharacterWillpowerAction.RestoreTemporary)
        .setEmoji("💚")
    );
  }

  options.push(
    new StringSelectMenuOptionBuilder()
      .setLabel("Set Max Health & Willpower Totals (Modal)")
      .setDescription("Configure maximum Health and Willpower boxes")
      .setValue(CharacterWillpowerAction.OpenTotalsModal)
      .setEmoji("⚙️")
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        CharacterControl.WillpowerTrackerMenu
      )
    )
    .setPlaceholder("🧠 Willpower Tracker — Spend, Heal & Totals...")
    .addOptions(options);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
};

/**
 * Renders the dedicated Humanity / Splat Tracker select menu (Row 4 of the Trackers tab).
 *
 * @param props - Splat tracker menu configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const CharacterSplatTrackerMenuComponent: UIComponent<
  CharacterQuickActionsProps
> = ({ handlerId, sessionId, character }) => {
  const options: StringSelectMenuOptionBuilder[] = [];
  let placeholder: string;

  if (
    character.splat === Splat.Vampire5th ||
    character.splat === Splat.Human5th ||
    character.splat === Splat.Ghoul5th
  ) {
    placeholder = "🕯️ Humanity & Stains Tracker...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Add 1 Stain")
        .setDescription("Marks 1 Stain on your Humanity track")
        .setValue(CharacterSplatTrackerAction.AddStain)
        .setEmoji("🩸"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Remove 1 Stain")
        .setDescription("Clears 1 Stain from your Humanity track")
        .setValue(CharacterSplatTrackerAction.RemoveStain)
        .setEmoji("✨"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Lose 1 Humanity")
        .setDescription("Decreases Humanity rating by 1 and clears Stains")
        .setValue(CharacterSplatTrackerAction.LoseHumanity)
        .setEmoji("💔"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Humanity")
        .setDescription("Increases Humanity rating by 1")
        .setValue(CharacterSplatTrackerAction.GainHumanity)
        .setEmoji("💚")
    );
  } else if (character.splat === Splat.Werewolf5th) {
    placeholder = "🐺 Forms, Harano & Hauglosk...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Shift to Crinos (War Form)")
        .setDescription("Grants +4 Health boxes while in Crinos")
        .setValue(CharacterSplatTrackerAction.ShiftCrinos)
        .setEmoji("🐺"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Shift to Homid (Human Form)")
        .setDescription("Reverts to baseline Health boxes")
        .setValue(CharacterSplatTrackerAction.ShiftHomid)
        .setEmoji("👤"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Shift to Glabro / Hispo / Lupus")
        .setDescription("Shifts into near-man, near-wolf, or wolf form")
        .setValue(CharacterSplatTrackerAction.ShiftLupus)
        .setEmoji("🐾"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Harano")
        .setDescription("Increases Harano gloom tracker by 1")
        .setValue(CharacterSplatTrackerAction.GainHarano)
        .setEmoji("🖤"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Hauglosk")
        .setDescription("Increases Hauglosk zealotry tracker by 1")
        .setValue(CharacterSplatTrackerAction.GainHauglosk)
        .setEmoji("⚡")
    );
  } else if (character.splat === Splat.Hunter5th) {
    placeholder = "🎯 Danger & Despair Tracker...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Increase Danger (+1)")
        .setDescription("Increases cell Danger rating by 1")
        .setValue(CharacterSplatTrackerAction.IncreaseDanger)
        .setEmoji("⚠️"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Decrease Danger (-1)")
        .setDescription("Decreases cell Danger rating by 1")
        .setValue(CharacterSplatTrackerAction.DecreaseDanger)
        .setEmoji("🛡️"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Toggle Despair State")
        .setDescription("Enter or recover from Hunter Despair")
        .setValue(CharacterSplatTrackerAction.ToggleDespair)
        .setEmoji("🌑")
    );
  } else if (character.splat === Splat.Mage20th) {
    placeholder = "🔮 Quintessence & Paradox Wheel...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Quintessence")
        .setDescription("Adds 1 Quintessence to the Avatar wheel")
        .setValue(CharacterSplatTrackerAction.GainQuintessence)
        .setEmoji("✨"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Spend 1 Quintessence")
        .setDescription("Spends 1 Quintessence from the Avatar wheel")
        .setValue(CharacterSplatTrackerAction.SpendQuintessence)
        .setEmoji("🔥"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Paradox")
        .setDescription("Adds 1 Paradox to the Avatar wheel")
        .setValue(CharacterSplatTrackerAction.GainParadox)
        .setEmoji("⚡"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Discharge 1 Paradox")
        .setDescription("Removes 1 Paradox from the Avatar wheel")
        .setValue(CharacterSplatTrackerAction.MitigateParadox)
        .setEmoji("🛡️")
    );
  } else if (character.splat === Splat.Changeling20th) {
    placeholder = "🧚 Glamour & Nightmare Tracker...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Glamour")
        .setDescription("Restores 1 point of Glamour")
        .setValue(CharacterSplatTrackerAction.GainGlamour)
        .setEmoji("✨"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Spend 1 Glamour")
        .setDescription("Spends 1 point of Glamour")
        .setValue(CharacterSplatTrackerAction.SpendGlamour)
        .setEmoji("🦋"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Gain 1 Temporary Nightmare")
        .setDescription("Increases temporary Nightmare by 1")
        .setValue(CharacterSplatTrackerAction.GainNightmare)
        .setEmoji("🌙")
    );
  } else {
    placeholder = "🦇 Blood & Morality Tracker...";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("Spend 1 Blood / Resource")
        .setDescription("Spends 1 point from primary pool")
        .setValue(CharacterSplatTrackerAction.SpendBlood)
        .setEmoji("🩸"),
      new StringSelectMenuOptionBuilder()
        .setLabel("Slake / Gain 1 Blood")
        .setDescription("Restores 1 point to primary pool")
        .setValue(CharacterSplatTrackerAction.SlakeBlood)
        .setEmoji("🍷")
    );
  }

  const select = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        CharacterControl.SplatTrackerMenu
      )
    )
    .setPlaceholder(placeholder)
    .addOptions(options);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
};

/**
 * Builds quick action and rolling dropdown options appropriate to the character's splat.
 *
 * @param character - Full character data record
 * @returns Array of select menu options
 */
function buildQuickActionOptions(
  character: CharacterData
): StringSelectMenuOptionBuilder[] {
  const options: StringSelectMenuOptionBuilder[] = [];

  if (character.splat === Splat.Vampire5th) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("🎲 Perform Rouse Check")
        .setDescription(
          "Roll 1d10 (Difficulty 6) — increases Hunger on failure"
        )
        .setValue(CharacterQuickAction.RouseCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🩹 Mend Superficial Health")
        .setDescription("Rouse blood to heal Superficial Health damage")
        .setValue(CharacterQuickAction.MendSuperficial),
      new StringSelectMenuOptionBuilder()
        .setLabel("⚖️ Perform Remorse Check")
        .setDescription("Roll empty Humanity boxes to clear Stains")
        .setValue(CharacterQuickAction.RemorseCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🔥 Perform Frenzy Check")
        .setDescription("Roll Willpower + 1/3 Humanity against Frenzy")
        .setValue(CharacterQuickAction.FrenzyCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🌅 Wake / Blush of Life")
        .setDescription("Perform Rouse check with Humanity reroll benefits")
        .setValue(CharacterQuickAction.WakeRoll)
    );
  } else if (character.splat === Splat.Werewolf5th) {
    const isCrinos = character.form === "Crinos";
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("🎲 Perform Rage Check")
        .setDescription("Roll 1d10 (Difficulty 6) — reduces Rage on failure")
        .setValue(CharacterQuickAction.RageCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel(isCrinos ? "👤 Shift to Homid" : "🐺 Shift to Crinos")
        .setDescription(
          isCrinos
            ? "Revert to human form (resets health modifier)"
            : "Shift into war form (+4 Health boxes)"
        )
        .setValue(
          isCrinos
            ? CharacterQuickAction.ShiftHomid
            : CharacterQuickAction.ShiftCrinos
        ),
      new StringSelectMenuOptionBuilder()
        .setLabel("🩹 Mend Superficial Health")
        .setDescription("Heal 1 superficial health damage")
        .setValue(CharacterQuickAction.MendSuperficial)
    );
  } else if (FIFTH_EDITION_SPLATS.includes(character.splat)) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("🩹 Mend Superficial Health")
        .setDescription("Heal 1 superficial health damage")
        .setValue(CharacterQuickAction.MendSuperficial)
    );
  } else {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("⚡ Roll Initiative (1d10 + Dex + Wits)")
        .setDescription("Rolls 20th Anniversary combat initiative")
        .setValue(CharacterQuickAction.InitiativeRoll),
      new StringSelectMenuOptionBuilder()
        .setLabel("🩹 Heal Damage")
        .setDescription("Heal 1 health damage box")
        .setValue(CharacterQuickAction.HealDamage)
    );
  }

  options.push(
    new StringSelectMenuOptionBuilder()
      .setLabel("✏️ Edit Concept & Ambition (Modal)")
      .setDescription(
        "Open a popup form to update your character's biography traits"
      )
      .setValue(CharacterQuickAction.OpenBioModal),
    new StringSelectMenuOptionBuilder()
      .setLabel("⚙️ Set Max Tracker Totals (Modal)")
      .setDescription("Open a popup form to configure max Health & Willpower")
      .setValue(CharacterQuickAction.OpenTotalsModal)
  );

  return options;
}

/**
 * Renders the quick actions and rolling tools select menu (Row 5 of the Trackers tab).
 *
 * @param props - Quick actions configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const CharacterQuickActionsComponent: UIComponent<
  CharacterQuickActionsProps
> = ({ handlerId, sessionId, character }) => {
  const quickActionSelect = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        CharacterControl.QuickActionMenu
      )
    )
    .setPlaceholder("⚡ Rolling & Sheet Actions (Rouse, Mend, Bio, Totals)...")
    .addOptions(buildQuickActionOptions(character));

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    quickActionSelect
  );
};
