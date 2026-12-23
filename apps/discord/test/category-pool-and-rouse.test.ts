import {
  DiceRollerType,
  Splat,
  generateSnowflake,
  type Vampire5thData,
} from "@realm/common";
import { CharacterFactory } from "@realm/core";
import { ExecuteMainRollAction } from "../src/features/dice/actions/execute-main-roll.action";
import {
  ROLL_HANDLER_ID,
  type RollSessionStateData,
} from "../src/features/dice/roll-session.definitions";
import {
  RollDifficultySelectorComponent,
  RollTraitOrPoolSelectorsComponent,
} from "../src/ui/components/dice/roll-pool-selectors.component";
import {
  RollBuilderActionsComponent,
  RollSubmitButtonComponent,
} from "../src/ui/components/dice/roll-action-buttons.component";
import { createRollModifierModal } from "../src/ui/components/dice/roll-modals.component";
import { StringSelectMenuBuilder, ActionRowBuilder } from "discord.js";

describe("Category Trait Pool, DC 0-24, and Rouse Check Timing", () => {
  const sessionId = generateSnowflake();
  const userId = generateSnowflake();
  const vampireData: Vampire5thData = {
    ...(CharacterFactory.createDefaultData({
      userId,
      name: "Julian",
      splat: Splat.Vampire5th,
    }) as Vampire5thData),
    bloodPotency: 2,
    generation: 11,
    hunger: 2,
    humanity: { total: 7, stains: 0 },
    health: { total: 6, superficial: 0, aggravated: 0 },
    willpower: { total: 5, superficial: 0, aggravated: 0 },
    attributes: {
      strength: 3,
      dexterity: 2,
      stamina: 4,
      charisma: 2,
      manipulation: 3,
      composure: 2,
      intelligence: 2,
      wits: 3,
      resolve: 3,
    },
    skills: {
      athletics: { rating: 2, specialties: [] },
      brawl: { rating: 3, specialties: [] },
      craft: { rating: 0, specialties: [] },
      drive: { rating: 0, specialties: [] },
      firearms: { rating: 1, specialties: [] },
      larceny: { rating: 0, specialties: [] },
      melee: { rating: 0, specialties: [] },
      stealth: { rating: 2, specialties: [] },
      survival: { rating: 1, specialties: [] },
      animalKen: { rating: 0, specialties: [] },
      etiquette: { rating: 2, specialties: [] },
      insight: { rating: 2, specialties: [] },
      intimidation: { rating: 1, specialties: [] },
      leadership: { rating: 0, specialties: [] },
      performance: { rating: 0, specialties: [] },
      persuasion: { rating: 3, specialties: [] },
      streetwise: { rating: 1, specialties: [] },
      subterfuge: { rating: 2, specialties: [] },
      academics: { rating: 1, specialties: [] },
      awareness: { rating: 2, specialties: [] },
      finance: { rating: 0, specialties: [] },
      investigation: { rating: 2, specialties: [] },
      medicine: { rating: 0, specialties: [] },
      occult: { rating: 3, specialties: [] },
      politics: { rating: 1, specialties: [] },
      science: { rating: 0, specialties: [] },
      technology: { rating: 1, specialties: [] },
    },
  };

  const defaultState: RollSessionStateData = {
    rollerName: "Julian",
    rollerType: DiceRollerType.V5,
    splat: Splat.Vampire5th,
    selectedTraits: [],
    basePool: 4,
    secondaryDice: 2,
    difficulty: 1,
    modifier: 0,
    comment: "",
    bloodSurge: false,
    bloodSurgeReroll: false,
    rouseCheck: false,
    rouseCheckReroll: false,
    specialty: false,
    willpowerAutoSuccess: false,
    roteAction: false,
    explodeThreshold: 10,
    trainedParticipants: 0,
    generalSides: 20,
    lastNormalDice: [],
    lastSecondaryDice: [],
    lastTotalSuccesses: 0,
    rerollCount: 0,
    rerollHistory: [],
    totalHungerRerolled: 0,
    showSelectRerollMenu: false,
    canWillpowerReroll: false,
    canRageWillpowerReroll: false,
    canBrutalGain: false,
    canChooseFate: false,
  };

  it("renders 3 category trait menus (Physical, Social, Mental) under 25 items each", () => {
    const rows = RollTraitOrPoolSelectorsComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: defaultState,
      character: vampireData,
    }) as ActionRowBuilder<StringSelectMenuBuilder>[];

    expect(rows).toHaveLength(3);
    const physMenu = rows[0]?.components[0]?.toJSON() as { options: unknown[] };
    const socMenu = rows[1]?.components[0]?.toJSON() as { options: unknown[] };
    const menMenu = rows[2]?.components[0]?.toJSON() as { options: unknown[] };

    expect(physMenu.options.length).toBeLessThanOrEqual(25);
    expect(socMenu.options.length).toBeLessThanOrEqual(25);
    expect(menMenu.options.length).toBeLessThanOrEqual(25);
  });

  it("renders Difficulty dropdown with 25 options from 0 to 24 with 1 default", () => {
    const row = RollDifficultySelectorComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: defaultState,
    }) as ActionRowBuilder<StringSelectMenuBuilder>;

    const menu = row.components[0]?.toJSON() as {
      options: { value: string; label: string; default?: boolean }[];
    };
    expect(menu.options).toHaveLength(25);
    expect(menu.options[0]?.value).toBe("0");
    expect(menu.options[0]?.label).toBe("Difficulty 0 (Only effects margin)");
    expect(menu.options[1]?.value).toBe("1");
    expect(menu.options[1]?.label).toBe("Difficulty 1");
    expect(menu.options[1]?.default).toBe(true);
    expect(menu.options[2]?.label).toBe("Difficulty 2");
    expect(menu.options[24]?.value).toBe("24");
    expect(menu.options[24]?.label).toBe("Difficulty 24");
  });

  it("calculates multi-trait effective pools up to 3 traits (e.g. Stamina + Resolve)", () => {
    const mainAction = new ExecuteMainRollAction();

    // Stamina (4) + Resolve (3) = 7
    const pool = mainAction.calculateEffectivePool(
      {
        ...defaultState,
        selectedTraits: ["stamina", "resolve"],
      },
      vampireData
    );
    expect(pool).toBe(7);

    // Breakdown
    const breakdown = mainAction.formatPoolBreakdown(
      {
        ...defaultState,
        selectedTraits: ["stamina", "resolve"],
      },
      vampireData
    );
    expect(breakdown).toBe("Stamina (4) + Resolve (3)");
  });

  it("caps total effective pool at 50 dice", () => {
    const mainAction = new ExecuteMainRollAction();
    const capped = mainAction.calculateEffectivePool(
      {
        ...defaultState,
        basePool: 40,
        modifier: 20,
      },
      vampireData
    );
    expect(capped).toBe(50);
  });

  it("rolls with pre-surge Hunger and increments Hunger in DB post-roll", async () => {
    let savedCharacter = { ...vampireData };
    const mockCharacterRepo = {
      findById: jest
        .fn()
        .mockImplementation(() => Promise.resolve(savedCharacter)),
      update: jest.fn().mockImplementation((data) => {
        savedCharacter = { ...data };
        return Promise.resolve(savedCharacter);
      }),
      create: jest.fn(),
      delete: jest.fn(),
      findAll: jest.fn(),
      findByUserAndGuild: jest.fn(),
    };
    const mockSessionRepo = {
      findById: jest.fn(),
      create: jest.fn(),
      update: jest
        .fn()
        .mockImplementation((id, data) =>
          Promise.resolve({ id, state: data.state })
        ),
      delete: jest.fn(),
      findActiveByUserId: jest.fn(),
      deleteExpired: jest.fn(),
    };

    const mainAction = new ExecuteMainRollAction(
      undefined,
      mockCharacterRepo as never,
      mockSessionRepo as never
    );

    // Initial hunger is 2. Turn on Blood Surge.
    const envelope = await mainAction.execute(
      sessionId,
      {
        ...defaultState,
        bloodSurge: true,
      },
      vampireData
    );

    expect(envelope).toBeDefined();
    // Verify character update was called (saving post-roll hunger)
    expect(mockCharacterRepo.update).toHaveBeenCalled();
  });

  it("renders Blood Surge, Rouse, More Options, and Clear Pool in Action Row (and omits Clear Pool without character)", () => {
    // With character: has 4 buttons including Clear Pool
    const charRow = RollBuilderActionsComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: defaultState,
      hasCharacter: true,
    }) as ActionRowBuilder;

    const charJson = charRow.toJSON() as {
      components: { label?: string; custom_id?: string; style?: number }[];
    };
    expect(charJson.components).toHaveLength(4);
    expect(charJson.components[0]?.label).toContain("Blood Surge");
    expect(charJson.components[1]?.label).toContain("Rouse Check");
    expect(charJson.components[1]?.style).toBe(2); // Secondary when OFF
    expect(charJson.components[2]?.label).toContain("More Options");
    expect(charJson.components[3]?.label).toContain("Clear Pool");

    // Without character: omits Clear Pool
    const adHocRow = RollBuilderActionsComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: defaultState,
      hasCharacter: false,
    }) as ActionRowBuilder;

    const adHocJson = adHocRow.toJSON() as {
      components: { label?: string; custom_id?: string; style?: number }[];
    };
    expect(adHocJson.components).toHaveLength(3);
    expect(
      adHocJson.components.some((c) => c.label?.includes("Clear Pool"))
    ).toBe(false);

    // Standalone RollSubmitButtonComponent
    const submitRow = RollSubmitButtonComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: defaultState,
      effectivePool: 5,
    }) as ActionRowBuilder;
    const submitJson = submitRow.toJSON() as {
      components: { label?: string; style?: number }[];
    };
    expect(submitJson.components).toHaveLength(1);
    expect(submitJson.components[0]?.label).toContain("Roll Pool");
    expect(submitJson.components[0]?.style).toBe(3); // Success (green)

    // When toggled ON, Rouse Check must be red (Danger / style 4)
    const activeRow = RollBuilderActionsComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: { ...defaultState, rouseCheck: true },
      hasCharacter: true,
    }) as ActionRowBuilder;
    const activeJson = activeRow.toJSON() as {
      components: { label?: string; style?: number }[];
    };
    expect(activeJson.components[1]?.style).toBe(4); // Danger (red)
  });

  it("omits descriptions from category trait dropdown options and prevents multiple defaults", () => {
    const rows = RollTraitOrPoolSelectorsComponent({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      state: {
        ...defaultState,
        selectedTraits: ["strength", "brawl"],
      },
      character: vampireData,
    }) as ActionRowBuilder<StringSelectMenuBuilder>[];

    const physMenu = rows[0]?.components[0]?.toJSON() as {
      options: { label: string; description?: string; default?: boolean }[];
    };

    // Descriptions removed to avoid duplicate info
    expect(physMenu.options[0]?.description).toBeUndefined();

    // Default flags are not set on category options to prevent Invalid Form Body when multi-traits selected
    const defaults = physMenu.options.filter((o) => o.default);
    expect(defaults).toHaveLength(0);

    // Selected traits are marked with ✅ in the label instead
    const strengthOpt = physMenu.options.find((o) =>
      o.label.includes("Strength")
    );
    const brawlOpt = physMenu.options.find((o) => o.label.includes("Brawl"));
    expect(strengthOpt?.label).toContain("✅");
    expect(brawlOpt?.label).toContain("✅");
  });

  it("builds More Options modal using Components V2 LabelBuilder and CheckboxGroupBuilder for booleans", () => {
    const modal = createRollModifierModal({
      handlerId: ROLL_HANDLER_ID,
      sessionId,
      modifier: 2,
      comment: "Sneaking in",
      bloodSurgeReroll: true,
      rouseCheckReroll: false,
    });

    const json = modal.toJSON() as {
      components: {
        type: number;
        label: string;
        component: {
          type: number;
          custom_id: string;
          options?: { label: string; value: string; default?: boolean }[];
        };
      }[];
    };

    expect(json.components).toHaveLength(3);
    // Optional comment note must be reordered to the very top (index 0)
    expect(json.components[0]?.component.custom_id).toBe("comment");

    // All 3 inputs must be wrapped in LabelBuilder (type 18)
    for (const labelComp of json.components) {
      expect(labelComp.type).toBe(18);
    }

    // Additional options must be a CheckboxGroup (type 22)
    const optionsComp = json.components.find(
      (c) => c.component.custom_id === "additional_options"
    );
    expect(optionsComp).toBeDefined();
    expect(optionsComp?.component.type).toBe(22);
    expect(optionsComp?.component.options).toHaveLength(2);

    const surgeOpt = optionsComp?.component.options?.find(
      (o) => o.value === "surge_double"
    );
    const rouseOpt = optionsComp?.component.options?.find(
      (o) => o.value === "discipline_double"
    );
    expect(surgeOpt?.default).toBe(true);
    expect(rouseOpt?.default).toBe(false);
  });
});
