import {
  DiceRollerType,
  Splat,
  generateSnowflake,
  type ICharacterRepository,
  type Vampire5thData,
} from "@realm/common";
import { CharacterFactory, SpecialRollService } from "@realm/core";
import { InteractionSessionRepository } from "@realm/repositories";
import {
  ROLL_HANDLER_ID,
  RollControl,
  SpecialRollType,
  type RollSessionStateData,
} from "../src/features/dice/roll-session.definitions";
import {
  RollBuilderCharacterStatsComponent,
  RollBuilderFormulaComponent,
  RollBuilderSummaryComponent,
  RollSpecialMenuComponent,
  createAdHocFrenzyModal,
  createAdHocMendModal,
  createAdHocRemorseModal,
  createAdHocWakeModal,
} from "../src/ui";
import { RollBuilderRecipe } from "../src/features/dice/roll.recipes";
import { ExecuteAdHocSpecialAction } from "../src/features/dice/actions/execute-adhoc-special.action";
import { ExecuteSpecialRollAction } from "../src/features/dice/actions/execute-special-roll.action";
import type { ActionRowBuilder, StringSelectMenuBuilder } from "discord.js";
import type { InterfaceContext } from "../src/framework";

describe("Roll Builder Restructuring & Ad-Hoc Special Modals", () => {
  const sessionId = generateSnowflake();
  const userId = generateSnowflake();

  const vampireData: Vampire5thData = {
    ...(CharacterFactory.createDefaultData({
      userId,
      name: "Julian Cross",
      splat: Splat.Vampire5th,
    }) as Vampire5thData),
    bloodPotency: 2,
    hunger: 3,
  };

  const adHocState: RollSessionStateData = {
    rollerType: DiceRollerType.V5,
    rollerName: "TestUser",
    basePool: 6,
    secondaryDice: 2,
    modifier: 0,
    difficulty: 2,
    specialty: false,
    willpowerAutoSuccess: false,
    bloodSurge: false,
    bloodSurgeReroll: false,
    rouseCheck: false,
    rouseCheckReroll: false,
    roteAction: false,
    explodeThreshold: 10,
    generalSides: 10,
    selectedTraits: [],
    trainedParticipants: 0,
    comment: "Sneaking through Elysium",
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

  const characterState: RollSessionStateData = {
    ...adHocState,
    characterId: vampireData.id,
    selectedTraits: ["dexterity", "stealth"],
  };

  describe("RollBuilderSummaryComponent & RollBuilderFormulaComponent", () => {
    it("renders title with roller type, character name as subheader, and omits Mode line", () => {
      const fragment = RollBuilderSummaryComponent({
        state: characterState,
        character: vampireData,
      });

      const headerBlock = (fragment as unknown[])[1] as {
        data: { content: string };
      };
      expect(headerBlock.data.content).toContain("#");
      expect(headerBlock.data.content).toContain("Vampire (V5) — Dice Roller");
      expect(headerBlock.data.content).toContain("### Julian Cross");
      expect(headerBlock.data.content).not.toContain("Mode:");
    });

    it("omits hunger dice and active toggles from text display in ad-hoc session", () => {
      const fragment = RollBuilderSummaryComponent({
        state: {
          ...adHocState,
          bloodSurge: true,
          rouseCheck: true,
        },
      });

      const headerBlock = (fragment as unknown[])[1] as {
        data: { content: string };
      };
      expect(headerBlock.data.content).toContain("### TestUser");
      expect(headerBlock.data.content).not.toContain("Hunger Dice:");
      expect(headerBlock.data.content).not.toContain("Active Toggles:");
      expect(headerBlock.data.content).not.toContain("Mode:");
    });

    it("formats character stats cleanly with Hunger and Blood Potency on separate lines", () => {
      const textBlock = RollBuilderCharacterStatsComponent({
        character: vampireData,
      }) as { data: { content: string } };

      const lines = textBlock.data.content.split("\n");
      expect(lines[0]).toContain("- **Hunger:**");
      expect(lines[0]).not.toContain("Blood Potency");
      expect(lines[1]).toContain("- **Blood Potency:**");
      expect(textBlock.data.content).toContain("Humanity:");
      expect(textBlock.data.content).toContain("Health:");
      expect(textBlock.data.content).toContain("Willpower:");
    });

    it("renders single Rouse Check option adapting with rouseCheckReroll state", () => {
      const standardRow = RollSpecialMenuComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: adHocState,
      }) as ActionRowBuilder<StringSelectMenuBuilder>;
      const standardJson = standardRow.toJSON() as {
        components: { options: { label: string; value: string }[] }[];
      };
      const standardOptions = standardJson.components[0]?.options ?? [];

      expect(
        standardOptions.some((o) => o.value === SpecialRollType.RouseReroll)
      ).toBe(false);
      const standardRouse = standardOptions.find(
        (o) => o.value === SpecialRollType.RouseCheck
      );
      expect(standardRouse?.label).toContain("🎲 Rouse Check (1d10)");

      const rerollRow = RollSpecialMenuComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: { ...adHocState, rouseCheckReroll: true },
      }) as ActionRowBuilder<StringSelectMenuBuilder>;
      const rerollJson = rerollRow.toJSON() as {
        components: { options: { label: string; value: string }[] }[];
      };
      const rerollOptions = rerollJson.components[0]?.options ?? [];

      const rerollRouse = rerollOptions.find(
        (o) => o.value === SpecialRollType.RouseCheck
      );
      expect(rerollRouse?.label).toContain(
        "🩸 Rouse Check (2d10 Discipline Reroll)"
      );
    });

    it("formats formula display matching roll result format with note", () => {
      const textBlock = RollBuilderFormulaComponent({
        state: characterState,
        character: vampireData,
        effectivePool: 7,
      }) as { data: { content: string } };

      expect(textBlock.data.content).toContain(
        "**Pool (7):** Dexterity + Stealth vs DC 2"
      );
      expect(textBlock.data.content).toContain(
        "**Note:** *Sneaking through Elysium*"
      );
    });
  });

  describe("RollBuilderRecipe Component Flow", () => {
    it("assembles the complete recipe body matching user layout order", () => {
      const recipe = RollBuilderRecipe({
        sessionId,
        state: characterState,
        character: vampireData,
        effectivePool: 7,
      });

      if (!("primary" in recipe)) {
        throw new Error("Expected primary message recipe");
      }

      const body = recipe.primary.body as unknown[];
      // Layout order:
      // 0: Summary (Banner + Header)
      // 1: Divider
      // 2: Character stats
      // 3: Divider
      // 4: Special Menu
      // 5: Divider
      // 6: Trait Selectors
      // 7: Difficulty Selector
      // 8: Builder Actions (toggles, more options, clear pool)
      // 9: Divider
      // 10: Formula
      // 11: Standalone Submit Button
      expect(body.length).toBe(12);

      // Verify actions row has Clear Pool for character
      const actionsRow = body[8] as ActionRowBuilder;
      const actionsJson = actionsRow.toJSON() as {
        components: { label?: string }[];
      };
      expect(
        actionsJson.components.some((c) => c.label?.includes("Clear Pool"))
      ).toBe(true);

      // Verify submit button row is standalone
      const submitRow = body[11] as ActionRowBuilder;
      const submitJson = submitRow.toJSON() as {
        components: { label?: string; style?: number }[];
      };
      expect(submitJson.components).toHaveLength(1);
      expect(submitJson.components[0]?.label).toContain("Roll Pool");
    });

    it("omits character stats and clear pool button when no character is attached", () => {
      const recipe = RollBuilderRecipe({
        sessionId,
        state: adHocState,
        effectivePool: 6,
      });

      if (!("primary" in recipe)) {
        throw new Error("Expected primary message recipe");
      }

      const body = recipe.primary.body as unknown[];
      // Without character: no stats section (and no extra divider)
      expect(body.length).toBe(10);

      // Builder actions row
      const actionsRow = body[6] as ActionRowBuilder;
      const actionsJson = actionsRow.toJSON() as {
        components: { label?: string }[];
      };
      expect(
        actionsJson.components.some((c) => c.label?.includes("Clear Pool"))
      ).toBe(false);
    });
  });

  describe("Ad-Hoc Special Modals & Action", () => {
    const adHocAction = new ExecuteAdHocSpecialAction();

    it("correctly identifies special rolls that require ad-hoc modals", () => {
      expect(adHocAction.needsModal(SpecialRollType.WakeRoll)).toBe(true);
      expect(adHocAction.needsModal(SpecialRollType.FrenzyCheck)).toBe(true);
      expect(adHocAction.needsModal(SpecialRollType.RemorseCheck)).toBe(true);
      expect(adHocAction.needsModal(SpecialRollType.MendSuperficial)).toBe(
        true
      );

      expect(adHocAction.needsModal(SpecialRollType.RouseCheck)).toBe(false);
      expect(adHocAction.needsModal(SpecialRollType.ResonanceRoll)).toBe(false);
      expect(adHocAction.needsModal(SpecialRollType.GeneralDiceModal)).toBe(
        false
      );
    });

    it("constructs valid modal builders for Wake, Frenzy, Remorse, and Mend", () => {
      const wakeModal = createAdHocWakeModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        humanity: 7,
      });
      expect(wakeModal.data.title).toContain("Wake");

      const frenzyModal = createAdHocFrenzyModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        difficulty: 2,
        willpower: 5,
        humanity: 7,
      });
      expect(frenzyModal.data.title).toContain("Frenzy");

      const remorseModal = createAdHocRemorseModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        humanity: 7,
        stains: 2,
      });
      expect(remorseModal.data.title).toContain("Remorse");

      const mendModal = createAdHocMendModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        bloodPotency: 2,
        currentHunger: 1,
      });
      expect(mendModal.data.title).toContain("Mend");
    });

    it("parses and executes ad-hoc Frenzy check modal submit", async () => {
      const mockSpecialAction = {
        execute: jest.fn().mockResolvedValue({
          primary: { ephemeral: true, body: [] },
          followUps: [],
        }),
      } as unknown as ExecuteSpecialRollAction;

      const mockCtx = {
        interaction: {
          isModalSubmit: () => true,
          fields: {
            getTextInputValue: (id: string) => {
              if (id === "difficulty") return "3";
              if (id === "willpower") return "6";
              if (id === "humanity") return "8";
              if (id === "modifier") return "1";
              return "";
            },
          },
        },
      } as unknown as InterfaceContext;

      await adHocAction.handleModalSubmit(
        mockCtx,
        sessionId,
        adHocState,
        RollControl.SubmitAdHocFrenzyModal,
        mockSpecialAction
      );

      expect(mockSpecialAction.execute).toHaveBeenCalledWith(
        sessionId,
        adHocState,
        SpecialRollType.FrenzyCheck,
        undefined,
        expect.objectContaining({
          difficulty: 3,
          willpower: 6,
          humanity: 8,
          modifier: 1,
        })
      );
    });

    it("parses and executes ad-hoc Remorse check modal submit", async () => {
      const mockSpecialAction = {
        execute: jest.fn().mockResolvedValue({
          primary: { ephemeral: true, body: [] },
          followUps: [],
        }),
      } as unknown as ExecuteSpecialRollAction;

      const mockCtx = {
        interaction: {
          isModalSubmit: () => true,
          fields: {
            getTextInputValue: (id: string) => {
              if (id === "humanity") return "6";
              if (id === "stains") return "3";
              return "";
            },
          },
        },
      } as unknown as InterfaceContext;

      await adHocAction.handleModalSubmit(
        mockCtx,
        sessionId,
        adHocState,
        RollControl.SubmitAdHocRemorseModal,
        mockSpecialAction
      );

      expect(mockSpecialAction.execute).toHaveBeenCalledWith(
        sessionId,
        adHocState,
        SpecialRollType.RemorseCheck,
        undefined,
        expect.objectContaining({
          humanity: 6,
          stains: 3,
        })
      );
    });
  });

  describe("ExecuteSpecialRollAction Rouse Check Formatting", () => {
    it("formats '↳ Hunger Increased → X/5' when a Rouse check fails", async () => {
      const mockSpecialService = {
        executeRouseCheck: jest.fn().mockReturnValue({
          rollType: SpecialRollType.RouseCheck,
          dice: [2],
          secondaryDice: [],
          passed: false,
          successes: 0,
          summary: "🩸 **Failed!**",
          updatedSecondaryValue: 4,
          accentColor: 0x8b0000,
        }),
      } as unknown as SpecialRollService;

      const mockCharRepo = {
        update: jest.fn().mockImplementation((c) => Promise.resolve(c)),
      } as unknown as ICharacterRepository;

      const mockSessionRepo = {
        update: jest.fn().mockImplementation((id, data) =>
          Promise.resolve({
            id,
            state: data.state,
          })
        ),
      } as unknown as InteractionSessionRepository;

      const action = new ExecuteSpecialRollAction(
        mockSpecialService,
        mockCharRepo,
        mockSessionRepo
      );

      const envelope = await action.execute(
        sessionId,
        { ...adHocState, secondaryDice: 3 },
        SpecialRollType.RouseCheck,
        vampireData
      );

      if (envelope.kind !== "message") {
        throw new Error("Expected message envelope");
      }

      expect(envelope.followUps[0]?.components).toBeDefined();
      const followUpJson = JSON.stringify(envelope.followUps[0]?.components);
      expect(followUpJson).toContain(
        "🩸 **Failed!**\\n↳ Hunger Increased → 4/5"
      );
    });
  });
});
