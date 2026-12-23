import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import { DiceRollerType } from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import {
  RollControl,
  SpecialRollType,
} from "../../../features/dice/roll-session.definitions";
import { formatRollTraitLabel } from "./roll-builder-summary.component";
import type { CharacterData, Snowflake } from "@realm/common";
import type { RollSessionStateData } from "../../../features/dice/roll-session.definitions";
import type { UIComponent } from "../../engine";

/**
 * Props for `RollTraitOrPoolSelectorsComponent`.
 */
export interface RollTraitOrPoolSelectorsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
  /** Optional stored character record */
  character?: CharacterData;
}

const PHYSICAL_TRAITS = [
  "strength",
  "dexterity",
  "stamina",
  "athletics",
  "brawl",
  "craft",
  "drive",
  "firearms",
  "larceny",
  "melee",
  "stealth",
  "survival",
] as const;

const SOCIAL_TRAITS = [
  "charisma",
  "manipulation",
  "composure",
  "appearance",
  "animalKen",
  "etiquette",
  "insight",
  "intimidation",
  "leadership",
  "performance",
  "persuasion",
  "streetwise",
  "subterfuge",
  "empathy",
  "expression",
] as const;

const MENTAL_TRAITS = [
  "intelligence",
  "wits",
  "resolve",
  "perception",
  "academics",
  "awareness",
  "finance",
  "investigation",
  "medicine",
  "occult",
  "politics",
  "science",
  "technology",
  "alertness",
  "computer",
  "law",
] as const;

function buildCategoryOptions(
  categoryTraits: readonly string[],
  rawAttrs: Record<string, number | { rating: number }>,
  rawSkills: Record<string, number | { rating: number }>,
  selectedTraits: readonly string[]
): StringSelectMenuOptionBuilder[] {
  const options: StringSelectMenuOptionBuilder[] = [];

  for (const key of categoryTraits) {
    let rating: number | undefined;
    let isAttr = false;

    if (key in rawAttrs) {
      const val = rawAttrs[key];
      rating = typeof val === "number" ? val : val?.rating;
      isAttr = true;
    } else if (key in rawSkills) {
      const val = rawSkills[key];
      rating = typeof val === "number" ? val : val?.rating;
      isAttr = false;
    }

    if (rating !== undefined) {
      const label = formatRollTraitLabel(key);
      const isSelected = selectedTraits.includes(key);
      const prefix = isSelected ? "✅ " : isAttr ? "🔸 " : "🔹 ";
      options.push(
        new StringSelectMenuOptionBuilder()
          .setLabel(`${prefix}${label} (${rating})`)
          .setValue(key)
      );
    }
  }

  return options.slice(0, 25);
}

/**
 * Renders Row 1, Row 2 & Row 3 of the `/roll` builder:
 * - When `character` is present: Physical, Social, and Mental Category Select Menus (1–3 traits combined)
 * - When ad-hoc: Base Pool Size Select Menu (Row 1) + Secondary Dice / Sides Select Menu (Row 2)
 *
 * @param props - Selector configuration
 * @returns Array of ActionRowBuilder nodes
 */
export const RollTraitOrPoolSelectorsComponent: UIComponent<
  RollTraitOrPoolSelectorsProps
> = ({ handlerId, sessionId, state, character }) => {
  if (character && "attributes" in character && "skills" in character) {
    const rawAttrs = character.attributes as unknown as Record<
      string,
      number | { rating: number }
    >;
    const rawSkills = character.skills as unknown as Record<
      string,
      number | { rating: number }
    >;
    const selectedTraits = state.selectedTraits ?? [];

    const physOptions = buildCategoryOptions(
      PHYSICAL_TRAITS,
      rawAttrs,
      rawSkills,
      selectedTraits
    );
    const socOptions = buildCategoryOptions(
      SOCIAL_TRAITS,
      rawAttrs,
      rawSkills,
      selectedTraits
    );
    const menOptions = buildCategoryOptions(
      MENTAL_TRAITS,
      rawAttrs,
      rawSkills,
      selectedTraits
    );

    const physMenu = new StringSelectMenuBuilder()
      .setCustomId(
        encodeSessionCustomId(
          handlerId,
          sessionId,
          RollControl.SelectPhysicalTraitMenu
        )
      )
      .setPlaceholder("1️⃣ Physical Traits (Strength, Dexterity, Brawl...)")
      .addOptions(physOptions);

    const socMenu = new StringSelectMenuBuilder()
      .setCustomId(
        encodeSessionCustomId(
          handlerId,
          sessionId,
          RollControl.SelectSocialTraitMenu
        )
      )
      .setPlaceholder(
        "2️⃣ Social Traits (Charisma, Manipulation, Persuasion...)"
      )
      .addOptions(socOptions);

    const menMenu = new StringSelectMenuBuilder()
      .setCustomId(
        encodeSessionCustomId(
          handlerId,
          sessionId,
          RollControl.SelectMentalTraitMenu
        )
      )
      .setPlaceholder("3️⃣ Mental Traits (Intelligence, Wits, Investigation...)")
      .addOptions(menOptions);

    return [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(physMenu),
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(socMenu),
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menMenu),
    ];
  }

  // Ad-Hoc Numeric Pool Selectors
  const poolOptions = Array.from({ length: 25 }, (_, idx) => {
    const count = idx + 1;
    return new StringSelectMenuOptionBuilder()
      .setLabel(`${count} ${count === 1 ? "Die" : "Dice"}`)
      .setValue(String(count))
      .setDefault(state.basePool === count);
  });

  const poolMenu = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        RollControl.SelectPoolSizeMenu
      )
    )
    .setPlaceholder("1️⃣ Select Total Dice Pool Size (1–25)...")
    .addOptions(poolOptions);

  if (
    state.rollerType === DiceRollerType.V5 ||
    state.rollerType === DiceRollerType.W5 ||
    state.rollerType === DiceRollerType.H5
  ) {
    const secondaryLabel =
      state.rollerType === DiceRollerType.V5
        ? "Hunger"
        : state.rollerType === DiceRollerType.W5
          ? "Rage"
          : "Desperation";

    const secondaryOptions = [0, 1, 2, 3, 4, 5].map((count) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(`${count} ${secondaryLabel} Dice`)
        .setValue(String(count))
        .setDefault(state.secondaryDice === count)
    );

    const secondaryMenu = new StringSelectMenuBuilder()
      .setCustomId(
        encodeSessionCustomId(
          handlerId,
          sessionId,
          RollControl.SelectSecondaryDiceMenu
        )
      )
      .setPlaceholder(`2️⃣ Select ${secondaryLabel} Dice (0–5)...`)
      .addOptions(secondaryOptions);

    return [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(poolMenu),
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        secondaryMenu
      ),
    ];
  }

  return [
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(poolMenu),
  ];
};

/**
 * Props for `RollDifficultySelectorComponent`.
 */
export interface RollDifficultySelectorProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
}

/**
 * Renders Row 3 of the `/roll` builder: Difficulty / Target Number Select Menu.
 *
 * @param props - Difficulty selector configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const RollDifficultySelectorComponent: UIComponent<
  RollDifficultySelectorProps
> = ({ handlerId, sessionId, state }) => {
  if (state.rollerType === DiceRollerType.Wod20) {
    const options = Array.from({ length: 10 }, (_, idx) => {
      const diff = idx + 1;
      const label =
        diff === 6 ? "Difficulty 6 (Standard)" : `Difficulty ${diff}`;

      return new StringSelectMenuOptionBuilder()
        .setLabel(label)
        .setValue(String(diff))
        .setDefault(state.difficulty === diff);
    });

    const select = new StringSelectMenuBuilder()
      .setCustomId(
        encodeSessionCustomId(
          handlerId,
          sessionId,
          RollControl.SelectDifficultyMenu
        )
      )
      .setPlaceholder("4️⃣ Select Target Number / Difficulty (1–10)...")
      .addOptions(options);

    return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      select
    );
  }

  const options = Array.from({ length: 25 }, (_, diff) => {
    const label =
      diff === 0 ? "Difficulty 0 (Only effects margin)" : `Difficulty ${diff}`;

    return new StringSelectMenuOptionBuilder()
      .setLabel(label)
      .setValue(String(diff))
      .setDefault(state.difficulty === diff);
  });

  const select = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        RollControl.SelectDifficultyMenu
      )
    )
    .setPlaceholder("4️⃣ Select Roll Difficulty / DC (0–24)...")
    .addOptions(options);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
};

/**
 * Props for `RollSpecialMenuComponent`.
 */
export interface RollSpecialMenuProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current roll session state */
  state: RollSessionStateData;
}

/**
 * Renders Row 4 of the `/roll` builder: Special Rolls Menu (Rouse, Remorse, Frenzy,
 * Wake, Mend Superficial, Resonance, Compulsion, Rage Check, Rite, Initiative, General XdY).
 *
 * @param props - Special rolls menu configuration
 * @returns `ActionRowBuilder<StringSelectMenuBuilder>`
 */
export const RollSpecialMenuComponent: UIComponent<RollSpecialMenuProps> = ({
  handlerId,
  sessionId,
  state,
}) => {
  const options: StringSelectMenuOptionBuilder[] = [];

  if (state.rollerType === DiceRollerType.V5) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel(
          state.rouseCheckReroll
            ? "🩸 Rouse Check (2d10 Discipline Reroll)"
            : "🎲 Rouse Check (1d10)"
        )
        .setDescription(
          state.rouseCheckReroll
            ? "Roll 2d10 and keep highest (configured in More Options)"
            : "Roll 1 Hunger die — increases Hunger on failure"
        )
        .setValue(SpecialRollType.RouseCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🩹 Mend Superficial Health")
        .setDescription("Perform a Rouse Check and mend Superficial Health")
        .setValue(SpecialRollType.MendSuperficial),
      new StringSelectMenuOptionBuilder()
        .setLabel("⚖️ Remorse Check")
        .setDescription("Roll empty Humanity boxes to clear Stains")
        .setValue(SpecialRollType.RemorseCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🔥 Frenzy Check")
        .setDescription("Roll Willpower + 1/3 Humanity against Frenzy")
        .setValue(SpecialRollType.FrenzyCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🌅 Wake / Blush of Life")
        .setDescription("Perform Rouse check with Humanity 8+ reroll")
        .setValue(SpecialRollType.WakeRoll),
      new StringSelectMenuOptionBuilder()
        .setLabel("🍷 Blood Resonance & Temperament")
        .setDescription("Roll d10s for Blood Resonance & Temperament intensity")
        .setValue(SpecialRollType.ResonanceRoll),
      new StringSelectMenuOptionBuilder()
        .setLabel("😈 Clan Compulsion Roll")
        .setDescription("Roll 1d10 to determine a random V5 Compulsion")
        .setValue(SpecialRollType.CompulsionRoll)
    );
  } else if (state.rollerType === DiceRollerType.W5) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("🐺 Single Rage Check (1d10)")
        .setDescription("Roll 1 Rage die — reduces Rage by 1 on failure")
        .setValue(SpecialRollType.RageCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🐺🐺 Double Rage Check (2d10)")
        .setDescription("Roll 2 Rage dice (e.g. shifting into Crinos)")
        .setValue(SpecialRollType.DoubleRageCheck),
      new StringSelectMenuOptionBuilder()
        .setLabel("🔥 Perform Rite Roll")
        .setDescription("Roll current pool with Rite participant bonuses")
        .setValue(SpecialRollType.RiteRoll)
    );
  } else if (state.rollerType === DiceRollerType.H5) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("⚠️ Trigger Overreach (+1 Danger)")
        .setDescription("Push limits and gain 1 Danger box")
        .setValue(SpecialRollType.HunterOverreach),
      new StringSelectMenuOptionBuilder()
        .setLabel("🕯️ Recover from Despair")
        .setDescription("Clear Despair status on this Hunter")
        .setValue(SpecialRollType.HunterDespair)
    );
  } else if (state.rollerType === DiceRollerType.Wod20) {
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel("⚡ Roll Initiative (1d10 + Dex + Wits)")
        .setDescription("Roll 20th Anniversary combat initiative")
        .setValue(SpecialRollType.InitiativeRoll)
    );
  }

  options.push(
    new StringSelectMenuOptionBuilder()
      .setLabel("🎯 General Dice Roll (XdY + Modifier Modal)")
      .setDescription("Open popup to roll custom polyhedral dice (e.g. 2d20+3)")
      .setValue(SpecialRollType.GeneralDiceModal)
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId(
      encodeSessionCustomId(
        handlerId,
        sessionId,
        RollControl.SelectSpecialRollMenu
      )
    )
    .setPlaceholder(
      "4️⃣ Special Rolls (Rouse, Remorse, Frenzy, Resonance, XdY)..."
    )
    .addOptions(options);

  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
};
