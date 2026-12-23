import {
  DiceRollerType,
  Splat,
  generateSnowflake,
  type Changeling20thData,
  type Hunter5thData,
  type ICharacterRepository,
  type Mage20thData,
  type Werewolf20thData,
} from "@realm/common";
import { CharacterFactory, SpecialRollService } from "@realm/core";
import {
  ROLL_HANDLER_ID,
  RollControl,
  SpecialRollType,
  type RollSessionStateData,
} from "../src/features/dice/roll-session.definitions";
import {
  RollBuilderActionsComponent,
  RollBuilderCharacterStatsComponent,
  RollDifficultySelectorComponent,
  RollSpecialMenuComponent,
  RollTraitOrPoolSelectorsComponent,
  createRollModifierModal,
} from "../src/ui";
import { RollBuilderControlsAction } from "../src/features/dice/actions/roll-builder-controls.action";
import { ExecuteSpecialRollAction } from "../src/features/dice/actions/execute-special-roll.action";
import { ExecuteMainRollAction } from "../src/features/dice/actions/execute-main-roll.action";
import type { ActionRowBuilder, StringSelectMenuBuilder } from "discord.js";
import type { InterfaceContext } from "../src/framework";
import { InteractionSessionRepository } from "@realm/repositories";

describe("Multi-Roller Audit & Cross-Contamination Prevention", () => {
  const sessionId = generateSnowflake();
  const userId = generateSnowflake();

  const baseState: RollSessionStateData = {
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
    comment: "Testing cross contamination",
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

  describe("More Options Modal Isolation", () => {
    it("renders V5 modal with Rouse checkboxes and NO Difficulty or Nightmare fields", () => {
      const modal = createRollModifierModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        rollerType: DiceRollerType.V5,
        modifier: 1,
        comment: "V5 sneaking",
        bloodSurgeReroll: true,
        rouseCheckReroll: false,
      });

      const json = modal.toJSON();
      const compJson = JSON.stringify(json.components);

      // Verify Comment and Modifier present
      expect(compJson).toContain("comment");
      expect(compJson).toContain("modifier");
      // Verify V5 Rouse Checkboxes present
      expect(compJson).toContain("additional_options");
      expect(compJson).toContain("surge_double");
      expect(compJson).toContain("discipline_double");

      // Verify Difficulty and Nightmare are NOT present
      expect(compJson).not.toContain('"custom_id":"difficulty"');
      expect(compJson).not.toContain("nightmare_dice");
    });

    it("renders WoD20 modal with Nightmare dice input and NO Rouse or Difficulty fields", () => {
      const modal = createRollModifierModal({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        rollerType: DiceRollerType.Wod20,
        modifier: 2,
        comment: "Changeling chimerical duel",
        nightmareDice: 3,
      });

      const json = modal.toJSON();
      const compJson = JSON.stringify(json.components);

      expect(compJson).toContain("comment");
      expect(compJson).toContain("modifier");
      // Verify Nightmare input present
      expect(compJson).toContain("nightmare_dice");
      expect(compJson).toContain("Changeling 20th");

      // Verify V5 Rouse and Difficulty are NOT present
      expect(compJson).not.toContain("additional_options");
      expect(compJson).not.toContain("surge_double");
      expect(compJson).not.toContain('"custom_id":"difficulty"');
    });

    it("renders W5, H5, CoD, and General modals with strictly Comment and Modifier", () => {
      for (const roller of [
        DiceRollerType.W5,
        DiceRollerType.H5,
        DiceRollerType.Cod,
        DiceRollerType.General,
      ]) {
        const modal = createRollModifierModal({
          handlerId: ROLL_HANDLER_ID,
          sessionId,
          rollerType: roller,
          modifier: 0,
          comment: "Testing clean modal",
        });

        const json = modal.toJSON();
        const compJson = JSON.stringify(json.components);

        expect(compJson).toContain("comment");
        expect(compJson).toContain("modifier");
        expect(compJson).not.toContain("additional_options");
        expect(compJson).not.toContain("nightmare_dice");
        expect(compJson).not.toContain('"custom_id":"difficulty"');
      }
    });
  });

  describe("Difficulty Selector Scale by Edition", () => {
    it("renders 1 to 10 target numbers for WoD20 with Difficulty 6 as default standard", () => {
      const row = RollDifficultySelectorComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: {
          ...baseState,
          rollerType: DiceRollerType.Wod20,
          difficulty: 6,
        },
      }) as ActionRowBuilder<StringSelectMenuBuilder>;

      const json = row.toJSON() as {
        components: {
          placeholder?: string;
          options: { label: string; value: string; default?: boolean }[];
        }[];
      };
      const select = json.components[0];
      expect(select?.placeholder).toContain("1–10");
      expect(select?.options).toHaveLength(10);
      expect(select?.options[0]?.value).toBe("1");
      expect(select?.options[9]?.value).toBe("10");

      const diff6 = select?.options.find((o) => o.value === "6");
      expect(diff6?.label).toContain("Difficulty 6 (Standard)");
      expect(diff6?.default).toBe(true);
    });

    it("renders 0 to 24 DC scale for 5th Edition (V5, W5, H5)", () => {
      for (const roller of [
        DiceRollerType.V5,
        DiceRollerType.W5,
        DiceRollerType.H5,
      ]) {
        const row = RollDifficultySelectorComponent({
          handlerId: ROLL_HANDLER_ID,
          sessionId,
          state: { ...baseState, rollerType: roller, difficulty: 2 },
        }) as ActionRowBuilder<StringSelectMenuBuilder>;

        const json = row.toJSON() as {
          components: {
            placeholder?: string;
            options: { label: string; value: string }[];
          }[];
        };
        const select = json.components[0];
        expect(select?.placeholder).toContain("0–24");
        expect(select?.options).toHaveLength(25);
        expect(select?.options[0]?.value).toBe("0");
        expect(select?.options[24]?.value).toBe("24");
      }
    });
  });

  describe("Ad-Hoc Pool Selectors Isolation", () => {
    it("omits secondary dice menu for WoD20, CoD, and General", () => {
      for (const roller of [
        DiceRollerType.Wod20,
        DiceRollerType.Cod,
        DiceRollerType.General,
      ]) {
        const rows = RollTraitOrPoolSelectorsComponent({
          handlerId: ROLL_HANDLER_ID,
          sessionId,
          state: { ...baseState, rollerType: roller },
        }) as ActionRowBuilder<StringSelectMenuBuilder>[];

        // Should contain only 1 action row: the base pool menu
        expect(rows).toHaveLength(1);
        const rowJson = rows[0]?.toJSON() as {
          components: { placeholder?: string }[];
        };
        expect(rowJson.components[0]?.placeholder).toContain("Pool Size");
      }
    });

    it("renders secondary dice menu for V5 (Hunger), W5 (Rage), and H5 (Desperation)", () => {
      const v5Rows = RollTraitOrPoolSelectorsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: { ...baseState, rollerType: DiceRollerType.V5 },
      }) as ActionRowBuilder<StringSelectMenuBuilder>[];
      expect(v5Rows).toHaveLength(2);
      expect(JSON.stringify(v5Rows[1]?.toJSON())).toContain("Hunger");

      const w5Rows = RollTraitOrPoolSelectorsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: { ...baseState, rollerType: DiceRollerType.W5 },
      }) as ActionRowBuilder<StringSelectMenuBuilder>[];
      expect(w5Rows).toHaveLength(2);
      expect(JSON.stringify(w5Rows[1]?.toJSON())).toContain("Rage");

      const h5Rows = RollTraitOrPoolSelectorsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: { ...baseState, rollerType: DiceRollerType.H5 },
      }) as ActionRowBuilder<StringSelectMenuBuilder>[];
      expect(h5Rows).toHaveLength(2);
      expect(JSON.stringify(h5Rows[1]?.toJSON())).toContain("Desperation");
    });
  });

  describe("Hunter 5th Edition Toggles & Special Rolls", () => {
    it("renders Desperation toggle button for H5 and toggles cleanly", () => {
      const row = RollBuilderActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: {
          ...baseState,
          rollerType: DiceRollerType.H5,
          bloodSurge: true,
          secondaryDice: 3,
        },
      }) as ActionRowBuilder;

      const compJson = JSON.stringify(row.toJSON());
      expect(compJson).toContain("🎯 Desperation (3): ON");

      const rowOff = RollBuilderActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: {
          ...baseState,
          rollerType: DiceRollerType.H5,
          bloodSurge: false,
          secondaryDice: 3,
        },
      }) as ActionRowBuilder;

      expect(JSON.stringify(rowOff.toJSON())).toContain("🎯 Desperation: OFF");
    });

    it("includes Overreach and Despair in Special Rolls menu for H5", () => {
      const row = RollSpecialMenuComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state: { ...baseState, rollerType: DiceRollerType.H5 },
      }) as ActionRowBuilder<StringSelectMenuBuilder>;

      const json = row.toJSON() as {
        components: { options: { label: string; value: string }[] }[];
      };
      const options = json.components[0]?.options ?? [];

      expect(
        options.some((o) => o.value === SpecialRollType.HunterOverreach)
      ).toBe(true);
      expect(
        options.some((o) => o.value === SpecialRollType.HunterDespair)
      ).toBe(true);
    });

    it("executes Hunter Overreach and Despair special roll actions cleanly", async () => {
      const hunterData: Hunter5thData = {
        ...(CharacterFactory.createDefaultData({
          userId,
          name: "Sam Winchester",
          splat: Splat.Hunter5th,
        }) as Hunter5thData),
        danger: 2,
        despair: true,
      };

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

      const specialAction = new ExecuteSpecialRollAction(
        new SpecialRollService(),
        mockCharRepo,
        mockSessionRepo
      );

      const overreachEnv = await specialAction.execute(
        sessionId,
        { ...baseState, rollerType: DiceRollerType.H5 },
        SpecialRollType.HunterOverreach,
        hunterData
      );

      if (overreachEnv.kind !== "message") {
        throw new Error("Expected message envelope");
      }
      expect(JSON.stringify(overreachEnv.followUps[0]?.components)).toContain(
        "Overreach"
      );

      const despairEnv = await specialAction.execute(
        sessionId,
        { ...baseState, rollerType: DiceRollerType.H5 },
        SpecialRollType.HunterDespair,
        hunterData
      );

      if (despairEnv.kind !== "message") {
        throw new Error("Expected message envelope");
      }
      expect(JSON.stringify(despairEnv.followUps[0]?.components)).toContain(
        "Despair"
      );
    });
  });

  describe("20th Edition Character Stats Display", () => {
    it("renders Changeling 20th stats with Glamour, Banality, and Nightmare", () => {
      const c20Data: Changeling20thData = {
        ...(CharacterFactory.createDefaultData({
          userId,
          name: "Robin Goodfellow",
          splat: Splat.Changeling20th,
        }) as Changeling20thData),
      };

      const block = RollBuilderCharacterStatsComponent({
        character: c20Data,
      }) as { data: { content: string } };

      expect(block.data.content).toContain("Glamour:");
      expect(block.data.content).toContain("Banality:");
      expect(block.data.content).toContain("Imbalance / Nightmare:");
      expect(block.data.content).toContain("Health:");
      expect(block.data.content).toContain("Willpower:");
    });

    it("renders Werewolf 20th stats with Rage and Gnosis", () => {
      const w20Data: Werewolf20thData = {
        ...(CharacterFactory.createDefaultData({
          userId,
          name: "Gorgoroth",
          splat: Splat.Werewolf20th,
        }) as Werewolf20thData),
      };

      const block = RollBuilderCharacterStatsComponent({
        character: w20Data,
      }) as { data: { content: string } };

      expect(block.data.content).toContain("Rage:");
      expect(block.data.content).toContain("Gnosis:");
      expect(block.data.content).toContain("Health:");
      expect(block.data.content).toContain("Willpower:");
    });

    it("renders Mage 20th stats with Arete, Quintessence, and Paradox", () => {
      const m20Data: Mage20thData = {
        ...(CharacterFactory.createDefaultData({
          userId,
          name: "Hermes Trismegistus",
          splat: Splat.Mage20th,
        }) as Mage20thData),
      };

      const block = RollBuilderCharacterStatsComponent({
        character: m20Data,
      }) as { data: { content: string } };

      expect(block.data.content).toContain("Arete:");
      expect(block.data.content).toContain("Quintessence:");
      expect(block.data.content).toContain("Paradox:");
      expect(block.data.content).toContain("Health:");
      expect(block.data.content).toContain("Willpower:");
    });
  });

  describe("Submit More Options Action Handler", () => {
    const mockSessionRepo = {
      update: jest.fn().mockImplementation((id, data) =>
        Promise.resolve({
          id,
          state: data.state,
        })
      ),
    } as unknown as InteractionSessionRepository;

    const action = new RollBuilderControlsAction(
      mockSessionRepo,
      new ExecuteMainRollAction()
    );

    it("parses Nightmare dice for WoD20 and preserves existing difficulty", async () => {
      const mockCtx = {
        interaction: {
          isModalSubmit: () => true,
          fields: {
            getTextInputValue: (id: string) => {
              if (id === "modifier") return "3";
              if (id === "comment") return "Nightmare strike";
              if (id === "nightmare_dice") return "4";
              return "";
            },
          },
        },
      } as unknown as InterfaceContext;

      await action.handle(
        mockCtx,
        sessionId,
        RollControl.SubmitMoreOptionsModal,
        { ...baseState, rollerType: DiceRollerType.Wod20, difficulty: 7 }
      );

      expect(mockSessionRepo.update).toHaveBeenCalledWith(
        sessionId,
        {
          state: expect.objectContaining({
            modifier: 3,
            difficulty: 7, // Kept unchanged
            secondaryDice: 4, // Updated from nightmare_dice
            comment: "Nightmare strike",
          }),
        },
        expect.anything()
      );
    });
  });
});
