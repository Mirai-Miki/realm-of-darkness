import { Emojis } from "@realm/assets";
import {
  ChronicleGame,
  DiceRollerType,
  Splat,
  generateSnowflake,
  UserError,
} from "@realm/common";
import { CharacterFactory } from "@realm/core";
import {
  buildSlashCommandFromMdx,
  encodeSessionCustomId,
  interactionDispatcher,
} from "../src/framework";
import type { DispatchableInteraction } from "../src/framework/interaction-router/interaction-dispatcher";
import {
  formatPoolFormulaLine,
  formatRollTitle,
} from "../src/features/dice/actions/roll-card-builder.util";
import {
  CharacterControl,
  CharacterCoordinator,
  CharacterHealthAction,
  CharacterQuickAction,
  CharacterSplatTrackerAction,
  CharacterWillpowerAction,
} from "../src/features/character";
import {
  ROLL_HANDLER_ID,
  RollControl,
  RollCoordinator,
  RollSessionStateDataSchema,
  SpecialRollType,
} from "../src/features/dice";
import {
  CardComponent,
  DiceEmojiTheme,
  formatCodDiceTray,
  formatDamageTracker5th,
  formatDotRating,
  formatH5DiceTray,
  formatHealthTracker20th,
  formatHumanityTracker5th,
  formatV5DiceTray,
  formatW5DiceTray,
  formatWod20DiceTray,
  getOutcomeAccentColor,
  formatOutcomeText,
  RollPostActionsComponent,
  RollResultCardComponent,
  SectionComponent,
} from "../src/ui";
import type {
  ActionRowBuilder,
  ContainerBuilder,
  MessageActionRowComponentBuilder,
  SectionBuilder,
  TextDisplayBuilder,
} from "discord.js";
import type {
  CharacterData,
  ChronicleData,
  CreateInteractionSessionInput,
  DiscordGuildChronicleData,
  Hunter5thData,
  ICharacterRepository,
  IChronicleRepository,
  IDiscordGuildChronicleRepository,
  Snowflake,
  TypedInteractionSession,
  UpdateInteractionSessionInput,
  Vampire5thData,
} from "@realm/common";
import type { InteractionSessionRepository } from "@realm/repositories";
import type { z } from "zod";
import type { CommandContext, InterfaceContext } from "../src/framework";

class InMemorySessionRepo {
  private readonly sessions = new Map<
    Snowflake,
    {
      id: Snowflake;
      userId: Snowflake;
      handlerId: string;
      step: string;
      state: Record<string, unknown>;
      expiresAt: Date;
      createdAt: Date;
      updatedAt: Date;
    }
  >();

  public async create<TOutput, TInput = TOutput>(
    input: CreateInteractionSessionInput<TOutput, TInput>,
    stateSchema: z.ZodType<TOutput, TInput>
  ): Promise<TypedInteractionSession<TOutput>> {
    const validatedState = stateSchema.parse(input.state);
    const id = generateSnowflake();
    const now = new Date();
    const row = {
      id,
      userId: input.userId,
      handlerId: input.handlerId,
      step: input.step,
      state: validatedState as Record<string, unknown>,
      expiresAt: new Date(now.getTime() + 3600000),
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(id, row);
    return { ...row, state: validatedState };
  }

  public async getActive<TState>(
    id: Snowflake,
    stateSchema: z.ZodType<TState, unknown>,
    expectedUserId?: Snowflake
  ): Promise<TypedInteractionSession<TState>> {
    const row = this.sessions.get(id);
    if (!row) throw new UserError("Session not found");
    if (expectedUserId && row.userId !== expectedUserId) {
      throw new UserError("Not your session");
    }
    return { ...row, state: stateSchema.parse(row.state) };
  }

  public async update<TState>(
    id: Snowflake,
    updates: UpdateInteractionSessionInput<TState>,
    stateSchema: z.ZodType<TState>
  ): Promise<TypedInteractionSession<TState>> {
    const row = this.sessions.get(id);
    if (!row) throw new UserError("Session not found");
    if (updates.step !== undefined) row.step = updates.step;
    if (updates.state !== undefined) {
      row.state = stateSchema.parse(updates.state) as Record<string, unknown>;
    }
    row.updatedAt = new Date();
    return { ...row, state: stateSchema.parse(row.state) };
  }

  public async delete(id: Snowflake): Promise<void> {
    this.sessions.delete(id);
  }
}

class InMemoryCharacterRepo implements ICharacterRepository {
  private readonly store = new Map<Snowflake, CharacterData>();

  public async findById(id: Snowflake): Promise<CharacterData | null> {
    const found = this.store.get(id);
    return found ? { ...found } : null;
  }

  public async findByUser(userId: Snowflake): Promise<CharacterData[]> {
    return Array.from(this.store.values()).filter((c) => c.userId === userId);
  }

  public async findByChronicle(
    chronicleId: Snowflake
  ): Promise<CharacterData[]> {
    return Array.from(this.store.values()).filter(
      (c) => c.chronicleId === chronicleId
    );
  }

  public async create(
    input: CharacterData | Omit<CharacterData, "id">
  ): Promise<CharacterData> {
    const id = "id" in input && input.id ? input.id : generateSnowflake();
    const data = { ...input, id } as CharacterData;
    this.store.set(id, data);
    return { ...data };
  }

  public async update(input: CharacterData): Promise<CharacterData>;
  public async update(
    input: CharacterData,
    options: { ignoreNotFound: true }
  ): Promise<CharacterData | null>;
  public async update(input: CharacterData): Promise<CharacterData | null> {
    this.store.set(input.id, { ...input });
    return { ...input };
  }

  public async upsert(input: CharacterData): Promise<CharacterData> {
    this.store.set(input.id, { ...input });
    return { ...input };
  }

  public async delete(id: Snowflake): Promise<void> {
    this.store.delete(id);
  }

  public async exists(id: Snowflake): Promise<boolean> {
    return this.store.has(id);
  }
}

describe("Custom Emoji Theme Utilities, Unified /roll Coordinator & Overhauled /character UI", () => {
  describe("Custom Application Emoji Theme Utilities", () => {
    it("should format 5th and 20th Edition trackers and dots using @realm/assets Emojis hashes", () => {
      const health5th = formatDamageTracker5th({
        total: 5,
        superficial: 2,
        aggravated: 1,
      });
      expect(health5th).toContain(Emojis.Tracker.Health.Default.Red);
      expect(health5th).toContain(Emojis.Tracker.Health.Default.Yellow);
      expect(health5th).toContain(Emojis.Tracker.Health.Default.Green);

      const health20th = formatHealthTracker20th({
        total: 7,
        bashing: 1,
        lethal: 1,
        aggravated: 1,
      });
      expect(health20th).toContain(Emojis.Tracker.Health.Default.Purple);
      expect(health20th).toContain(Emojis.Tracker.Health.Default.Red);
      expect(health20th).toContain(Emojis.Tracker.Health.Default.Yellow);

      const humanity = formatHumanityTracker5th({ total: 7, stains: 2 });
      expect(humanity).toContain(Emojis.Tracker.Humanity.Default.Stain);
      expect(humanity).toContain(Emojis.Tracker.Dots.Filled3);
      expect(humanity).toContain(Emojis.Misc.BlackDot);

      const dots = formatDotRating(3, 5);
      expect(dots).toContain(Emojis.Tracker.Dots.Filled3);
      expect(dots).toContain(Emojis.Tracker.Dots.Empty);
    });

    it("should build CardComponent with accentColor and SectionComponent with thumbnail accessory", () => {
      const sectionWithThumb = SectionComponent({
        content: "Section content text",
        thumbnailUrl: "https://example.com/avatar.png",
      }) as SectionBuilder;
      const sectionJson = sectionWithThumb.toJSON();
      expect(sectionJson.type).toBe(9);
      expect(sectionJson.accessory).toBeDefined();

      const sectionWithoutThumb = SectionComponent({
        content: "Section without thumbnail",
      }) as TextDisplayBuilder;
      const textJson = sectionWithoutThumb.toJSON();
      expect(textJson.type).toBe(10);

      const card = CardComponent({
        accentColor: 0xd4af37,
        body: [sectionWithThumb, sectionWithoutThumb],
      }) as ContainerBuilder;
      const cardJson = card.toJSON();
      expect(cardJson.type).toBe(17);
      expect(cardJson.accent_color).toBe(0xd4af37);
      expect(cardJson.components).toHaveLength(2);
    });

    it("should build and serialize RollResultCardComponent cleanly with or without thumbnails", () => {
      // 1. With thumbnail
      const withThumb = RollResultCardComponent({
        diceTray: "🎲 🎲 🎲",
        accentColor: 0x2ecc71,
        title: "Test Rouse Check",
        authorLine: "🩸 Carmilla",
        thumbnailUrl: "https://example.com/carmilla.png",
        poolBreakdown: "Hunger: 2",
        resultSummary: "✅ Success! Hunger unchanged.",
        diceBreakdown: "Die: [8]",
      }) as [TextDisplayBuilder, ContainerBuilder];

      expect(withThumb).toHaveLength(2);
      expect(withThumb[0].toJSON().type).toBe(10);
      expect(withThumb[0].toJSON().content).toBe("🎲 🎲 🎲");
      const containerWithThumbJson = withThumb[1].toJSON();
      expect(containerWithThumbJson.type).toBe(17);
      expect(containerWithThumbJson.accent_color).toBe(0x2ecc71);

      // 2. Without thumbnail (ad-hoc roll or character without avatar)
      const withoutThumb = RollResultCardComponent({
        diceTray: "🎲 🎲",
        accentColor: 0x34495e,
        title: "Ad-hoc Roll",
        resultSummary: "Failure",
      }) as [TextDisplayBuilder, ContainerBuilder];

      expect(withoutThumb).toHaveLength(2);
      expect(withoutThumb[0].toJSON().type).toBe(10);
      // Serializing to JSON must NOT throw the _UnionValidator error
      const containerWithoutThumbJson = withoutThumb[1].toJSON();
      expect(containerWithoutThumbJson.type).toBe(17);
      expect(containerWithoutThumbJson.accent_color).toBe(0x34495e);
    });

    it("should format roll titles and pool formula lines cleanly", () => {
      expect(formatRollTitle(DiceRollerType.V5, "Dice Roll")).toBe(
        "Vampire (V5) — Dice Roll"
      );
      expect(formatRollTitle(DiceRollerType.V5, "Rouse Check")).toBe(
        "Vampire (V5) — Rouse Check"
      );
      expect(formatRollTitle(DiceRollerType.W5, "Rage Check")).toBe(
        "Werewolf (W5) — Rage Check"
      );

      // Trait breakdown with DC
      expect(
        formatPoolFormulaLine(
          7,
          "Strength (3) + Brawl (4) + Blood Surge (+2)",
          2
        )
      ).toBe(
        "**Pool (7):** Strength (3) + Brawl (4) + Blood Surge (+2) vs DC 2"
      );

      // Ad-hoc without traits
      expect(formatPoolFormulaLine(6, undefined, 3)).toBe(
        "**Pool (6):** 6d10 vs DC 3"
      );
    });

    it("should place notes under dice and append DC to formula in RollResultCardComponent", () => {
      const card = RollResultCardComponent({
        diceTray: "🎲 🎲",
        accentColor: 0x2ecc71,
        title: "Vampire (V5) — Dice Roll",
        poolBreakdown: "**Pool (7):** Strength (3) + Brawl (4)",
        difficulty: 2,
        diceBreakdown: "Dice: `[10, 8]` `[1]`",
        notes: "Ambush from shadows",
        resultSummary: "Rolled: **2 Successes** vs Diff 2",
      }) as [TextDisplayBuilder, ContainerBuilder];

      expect(card).toHaveLength(2);
      const containerJson = card[1].toJSON();
      const textDisplays = containerJson.components.filter(
        (c) => c.type === 10
      );
      const diceDetailsText = textDisplays.find(
        (c) =>
          "content" in c && (c as { content: string }).content.includes("Dice:")
      ) as { content: string } | undefined;
      expect(diceDetailsText).toBeDefined();
      expect(diceDetailsText?.content).toContain(
        "> **Pool (7):** Strength (3) + Brawl (4) vs DC 2"
      );
      expect(diceDetailsText?.content).toContain("Dice: `[10, 8]` `[1]`");
      expect(diceDetailsText?.content).toContain("*Note: Ambush from shadows*");
    });

    it("should format tabletop outcome types cleanly into title case with spaces", () => {
      expect(formatOutcomeText("messyCritical")).toBe("Messy Critical");
      expect(formatOutcomeText("MESSY_CRITICAL")).toBe("Messy Critical");
      expect(formatOutcomeText("bestialFailure")).toBe("Bestial Failure");
      expect(formatOutcomeText("critical")).toBe("Critical Success");
      expect(formatOutcomeText("totalFailure")).toBe("Total Failure");
      expect(formatOutcomeText("brutalFailure")).toBe("Brutal Failure");
      expect(formatOutcomeText("rageCritical")).toBe("Rage Critical");
      expect(formatOutcomeText("chooseYourFate")).toBe("Choose Your Fate");
      expect(formatOutcomeText("success")).toBe("Success");
      expect(formatOutcomeText("failure")).toBe("Failure");
    });

    it("should render enlarged ## Outcome line and style reroll buttons as secondary without emojis", () => {
      // 1. Outcome line sizing and title casing in card
      const card = RollResultCardComponent({
        diceTray: "🎲 🎲",
        accentColor: 0x9b59b6,
        title: "Vampire (V5) — Dice Roll",
        resultSummary:
          "Rolled: **5 Successes** vs Diff 2 *(Margin: +3)*\n**Outcome:** `MESSY_CRITICAL`",
      }) as [TextDisplayBuilder, ContainerBuilder];

      const containerJson = card[1].toJSON();
      const section = containerJson.components.find((c) => c.type === 9) as
        { components?: Array<{ content?: string }> } | undefined;
      const outcomeText =
        section?.components?.[0]?.content ??
        (
          containerJson.components.find(
            (c) =>
              c.type === 10 &&
              "content" in c &&
              (c as { content: string }).content.includes("Messy Critical")
          ) as { content: string } | undefined
        )?.content;

      expect(outcomeText).toBeDefined();
      expect(outcomeText).toContain("## Messy Critical");
      expect(outcomeText).not.toContain("Outcome:");

      // 2. Post-action buttons: no emojis, Secondary style (2)
      const postActionsNormal = RollPostActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId: generateSnowflake(),
        state: {
          rollerName: "Vampire",
          rollerType: DiceRollerType.V5,
          basePool: 4,
          secondaryDice: 2,
          difficulty: 2,
          modifier: 0,
          comment: "",
          bloodSurge: false,
          bloodSurgeReroll: false,
          rouseCheck: false,
          rouseCheckReroll: false,
          selectedTraits: [],
          specialty: false,
          willpowerAutoSuccess: false,
          roteAction: false,
          explodeThreshold: 10,
          trainedParticipants: 0,
          generalSides: 10,
          lastNormalDice: [2, 4, 8],
          lastSecondaryDice: [10],
          lastTotalSuccesses: 2,
          rerollCount: 0,
          rerollHistory: [],
          totalHungerRerolled: 0,
          canWillpowerReroll: true,
          canRageWillpowerReroll: false,
          canBrutalGain: false,
          canChooseFate: false,
          showSelectRerollMenu: false,
        },
      });

      expect(Array.isArray(postActionsNormal)).toBe(true);
      const normalRows =
        postActionsNormal as ActionRowBuilder<MessageActionRowComponentBuilder>[];
      expect(normalRows).toHaveLength(1);
      const actionRowJson = normalRows[0].toJSON();
      const buttons = actionRowJson.components as Array<{
        label: string;
        style: number;
        disabled?: boolean;
      }>;
      expect(buttons[0].label).toBe("Willpower Reroll");
      expect(buttons[0].style).toBe(2); // ButtonStyle.Secondary
      expect(buttons[0].disabled).toBeFalsy();
      expect(buttons[1].label).toBe("Select Reroll");
      expect(buttons[1].style).toBe(2); // ButtonStyle.Secondary
      expect(buttons[1].disabled).toBeFalsy();

      // 3. Only hunger dice: Quick reroll disabled, Select reroll enabled
      const postActionsOnlyHunger = RollPostActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId: generateSnowflake(),
        state: {
          rollerName: "Vampire",
          rollerType: DiceRollerType.V5,
          basePool: 2,
          secondaryDice: 2,
          difficulty: 2,
          modifier: 0,
          comment: "",
          bloodSurge: false,
          bloodSurgeReroll: false,
          rouseCheck: false,
          rouseCheckReroll: false,
          selectedTraits: [],
          specialty: false,
          willpowerAutoSuccess: false,
          roteAction: false,
          explodeThreshold: 10,
          trainedParticipants: 0,
          generalSides: 10,
          lastNormalDice: [],
          lastSecondaryDice: [1, 2],
          lastTotalSuccesses: 1,
          rerollCount: 0,
          rerollHistory: [],
          totalHungerRerolled: 0,
          canWillpowerReroll: true,
          canRageWillpowerReroll: false,
          canBrutalGain: false,
          canChooseFate: false,
          showSelectRerollMenu: false,
        },
      });

      const onlyHungerRows =
        postActionsOnlyHunger as ActionRowBuilder<MessageActionRowComponentBuilder>[];
      const onlyHungerButtons = onlyHungerRows[0].toJSON().components as Array<{
        label: string;
        style: number;
        disabled?: boolean;
      }>;
      expect(onlyHungerButtons[0].label).toBe("Willpower Reroll");
      expect(onlyHungerButtons[0].disabled).toBe(true);
      expect(onlyHungerButtons[1].label).toBe("Select Reroll");
      expect(onlyHungerButtons[1].disabled).toBe(false);

      // 4. After 3 rerolls: both buttons disabled
      const postActions3Rerolls = RollPostActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId: generateSnowflake(),
        state: {
          rollerName: "Vampire",
          rollerType: DiceRollerType.V5,
          basePool: 4,
          secondaryDice: 2,
          difficulty: 2,
          modifier: 0,
          comment: "",
          bloodSurge: false,
          bloodSurgeReroll: false,
          rouseCheck: false,
          rouseCheckReroll: false,
          selectedTraits: [],
          specialty: false,
          willpowerAutoSuccess: false,
          roteAction: false,
          explodeThreshold: 10,
          trainedParticipants: 0,
          generalSides: 10,
          lastNormalDice: [2, 4, 8],
          lastSecondaryDice: [10],
          lastTotalSuccesses: 2,
          rerollCount: 3,
          rerollHistory: ["Reroll 1", "Reroll 2", "Reroll 3"],
          totalHungerRerolled: 0,
          canWillpowerReroll: true,
          canRageWillpowerReroll: false,
          canBrutalGain: false,
          canChooseFate: false,
          showSelectRerollMenu: false,
        },
      });

      const threeRerollsRows =
        postActions3Rerolls as ActionRowBuilder<MessageActionRowComponentBuilder>[];
      const threeRerollsButtons = threeRerollsRows[0].toJSON()
        .components as Array<{
        label: string;
        style: number;
        disabled?: boolean;
      }>;
      expect(threeRerollsButtons[0].disabled).toBe(true);
      expect(threeRerollsButtons[1].disabled).toBe(true);
    });

    it("should update ephemeral message in-place on modal submit from message", async () => {
      const updateMock = jest.fn().mockResolvedValue(undefined);
      const replyMock = jest.fn().mockResolvedValue(undefined);

      const fakeModalInteraction = {
        isModalSubmit: () => true,
        isFromMessage: () => true,
        isMessageComponent: () => false,
        deferred: false,
        replied: false,
        message: {
          flags: {
            has: (flag: number) => flag === 64, // Ephemeral flag (64)
          },
        },
        update: updateMock,
        reply: replyMock,
      };

      await interactionDispatcher.dispatch(
        fakeModalInteraction as unknown as DispatchableInteraction,
        {
          kind: "message",
          primary: {
            delivery: "auto",
            ephemeral: true,
            components: [],
          },
          followUps: [],
        }
      );

      expect(updateMock).toHaveBeenCalled();
      expect(replyMock).not.toHaveBeenCalled();
    });

    it("should resolve legacy-matching integer accent colors for roll outcomes", () => {
      expect(getOutcomeAccentColor("Critical Success")).toBe(0xd4af37);
      expect(getOutcomeAccentColor("Success")).toBe(0x2ecc71);
      expect(getOutcomeAccentColor("Messy Critical")).toBe(0xcd0e0e);
      expect(getOutcomeAccentColor("Bestial Failure")).toBe(0xcd0e0e);
      expect(getOutcomeAccentColor("Failure")).toBe(0x34495e);
      expect(getOutcomeAccentColor("Botch")).toBe(0x8b0000);
    });

    it("should format V5, W5, H5, WoD20, and CofD dice trays with default and WoD themes", () => {
      const v5Default = formatV5DiceTray([10, 7, 2], [10, 8, 3, 1]);
      expect(v5Default).toContain(Emojis.Dice.V5.Default.Primary.Crit);
      expect(v5Default).toContain(Emojis.Dice.V5.Default.Secondary.Bestial);

      const v5Wod = formatV5DiceTray([10], [1], DiceEmojiTheme.Wod);
      expect(v5Wod).toContain(Emojis.Dice.V5.Wod.Primary.Crit);
      expect(v5Wod).toContain(Emojis.Dice.V5.Wod.Secondary.Bestial);

      const w5Tray = formatW5DiceTray([10, 6], [10, 2]);
      expect(w5Tray).toContain(Emojis.Dice.W5.Default.Secondary.Brutal);

      const h5Tray = formatH5DiceTray([10], [1]);
      expect(h5Tray).toContain(Emojis.Dice.H5.Default.Secondary.Choice);

      const wod20Tray = formatWod20DiceTray([10, 6, 3, 1], 6, [10]);
      expect(wod20Tray).toContain(Emojis.Dice.Wod20.Default.Pass.N10);
      expect(wod20Tray).toContain(Emojis.Dice.Wod20.Default.Fail.Botch);
      expect(wod20Tray).toContain(Emojis.Dice.Wod20.Default.Nightmare);

      const codTray = formatCodDiceTray([10, 8, 4], false);
      expect(codTray).toContain(Emojis.Dice.Wod20.Default.Pass.N8);
    });
  });

  describe("MDX /roll Command Definition", () => {
    it("should build the /roll SlashCommandBuilder directly from roll.mdx", () => {
      const builder = buildSlashCommandFromMdx(ROLL_HANDLER_ID);
      const json = builder.toJSON();

      expect(json.name).toBe("roll");
      expect(json.options).toHaveLength(2);
      expect(json.options?.[0]?.name).toBe("name");
      expect(json.options?.[1]?.name).toBe("roller");
    });
  });

  describe("RollCoordinator Context-Sensitive Workflows & Message Ordering", () => {
    const userId = generateSnowflake();
    const guildId = generateSnowflake();
    const chronicleId = generateSnowflake();

    it("should detect a stored character, build trait pools, update ephemeral sheet first, and emit public roll follow-up second", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const coordinator = new RollCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo
      );

      // Seed a V5 character
      const seeded = await characterRepo.create(
        CharacterFactory.createDefaultData({
          userId,
          name: "Carmilla",
          splat: Splat.Vampire5th,
        })
      );

      const createSpy = jest.spyOn(sessionRepo, "create");

      const cmdCtx = {
        interaction: {
          user: { id: userId },
          guildId,
          options: {
            getString: (opt: string) => (opt === "name" ? "Carmilla" : null),
          },
        },
      } as unknown as CommandContext;

      const builderEnvelope = await coordinator.execute(cmdCtx);
      expect(builderEnvelope.kind).toBe("message");
      if (builderEnvelope.kind === "message") {
        expect(builderEnvelope.primary.ephemeral).toBe(true);
        expect(builderEnvelope.followUps).toHaveLength(0);
      }

      const session = await createSpy.mock.results[0]?.value;
      expect(session.state.characterId).toBe(seeded.id);
      expect(session.state.rollerType).toBe(DiceRollerType.V5);

      // Select Attribute (dexterity) and Skill (stealth)
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.SelectAttributeMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: ["dexterity"],
        },
      } as unknown as InterfaceContext);

      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.SelectSkillMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: ["stealth"],
        },
      } as unknown as InterfaceContext);

      // Toggle Blood Surge ON (triggers Rouse Check on execute)
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.ToggleOption1
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      // Execute main pool roll -> verifies primary is ephemeral:true (character sheet first) and followUp[0] is ephemeral:false (public roll second)
      const rollEnvelope = await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.ExecuteRoll
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      expect(rollEnvelope.kind).toBe("message");
      if (rollEnvelope.kind === "message") {
        expect(rollEnvelope.primary.ephemeral).toBe(true);
        expect(rollEnvelope.followUps).toHaveLength(1);
        expect(rollEnvelope.followUps[0]?.ephemeral).toBe(false);
      }

      // Execute Special Roll: Rouse Check
      const rouseEnvelope = await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.SelectSpecialRollMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: [SpecialRollType.RouseCheck],
        },
      } as unknown as InterfaceContext);

      expect(rouseEnvelope.kind).toBe("message");
      if (rouseEnvelope.kind === "message") {
        expect(rouseEnvelope.primary.ephemeral).toBe(true);
        expect(rouseEnvelope.followUps).toHaveLength(1);
        expect(rouseEnvelope.followUps[0]?.ephemeral).toBe(false);
      }

      // Execute Willpower Reroll -> spends 1 Superficial Willpower on Carmilla
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.WillpowerReroll
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const updatedCarmilla = (await characterRepo.findById(
        seeded.id
      )) as Vampire5thData;
      expect(updatedCarmilla.willpower.superficial).toBe(1);
    });

    it("should resolve ad-hoc roller type from Chronicle defaultGame when name is not a stored character", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const mockChronicleRepo = {
        findById: jest.fn().mockResolvedValue({
          id: chronicleId,
          name: "Garou Chronicle",
          iconUrl: "",
          defaultGame: ChronicleGame.Werewolf5th,
          storytellerRoleIds: [],
          createdAt: new Date(),
          lastUpdated: new Date(),
        } satisfies ChronicleData),
      } as unknown as IChronicleRepository;

      const mockLinkRepo = {
        findByDiscordId: jest.fn().mockResolvedValue([
          {
            discordId: guildId,
            chronicleId,
            createdAt: new Date(),
            lastUpdated: new Date(),
          } satisfies DiscordGuildChronicleData,
        ]),
      } as unknown as IDiscordGuildChronicleRepository;

      const coordinator = new RollCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo,
        mockChronicleRepo,
        mockLinkRepo
      );

      const createSpy = jest.spyOn(sessionRepo, "create");

      const cmdCtx = {
        interaction: {
          user: { id: userId },
          guildId,
          options: {
            getString: (opt: string) =>
              opt === "name" ? "Black Spiral NPC" : null,
          },
        },
        guild: { discordId: guildId },
      } as unknown as CommandContext;

      await coordinator.execute(cmdCtx);
      const session = await createSpy.mock.results[0]?.value;
      expect(session.state.rollerType).toBe(DiceRollerType.W5);
    });

    it("should resolve Hunter 5th Overreach (+1 Danger) and Despair post-roll choices", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const coordinator = new RollCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo
      );

      const hunter = await characterRepo.create(
        CharacterFactory.createDefaultData({
          userId,
          name: "Dean",
          splat: Splat.Hunter5th,
        })
      );

      const session = await sessionRepo.create(
        {
          userId,
          handlerId: ROLL_HANDLER_ID,
          step: "result",
          state: {
            characterId: hunter.id,
            rollerName: hunter.name,
            rollerType: DiceRollerType.H5,
            splat: Splat.Hunter5th,
            basePool: 4,
            secondaryDice: 2,
            difficulty: 2,
            lastNormalDice: [8, 9],
            lastSecondaryDice: [1, 7],
            lastTotalSuccesses: 3,
            canChooseFate: true,
          },
        },
        RollSessionStateDataSchema
      );

      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.ResolveOverreach
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const updatedHunter = (await characterRepo.findById(
        hunter.id
      )) as Hunter5thData;
      expect(updatedHunter.danger).toBe(2);
    });

    it("should toggle Select Reroll menu and perform selective reroll with differential breakdown and hunger warning", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const coordinator = new RollCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo
      );

      const vampire = await characterRepo.create(
        CharacterFactory.createDefaultData({
          userId,
          name: "Julian",
          splat: Splat.Vampire5th,
        })
      );

      const originalTitle = "Pool 5 | Hunger 1 | Diff 2";

      const session = await sessionRepo.create(
        {
          userId,
          handlerId: ROLL_HANDLER_ID,
          step: "result",
          state: {
            characterId: vampire.id,
            rollerName: vampire.name,
            rollerType: DiceRollerType.V5,
            splat: Splat.Vampire5th,
            basePool: 4,
            secondaryDice: 1,
            difficulty: 2,
            lastNormalDice: [2, 4, 8, 10],
            lastSecondaryDice: [1],
            originalNormalDice: [2, 4, 8, 10],
            originalSecondaryDice: [1],
            lastTotalSuccesses: 2,
            lastRollTitle: originalTitle,
            canWillpowerReroll: true,
            showSelectRerollMenu: false,
          },
        },
        RollSessionStateDataSchema
      );

      // 1. Toggle Select Reroll menu ON
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.SelectRerollToggle
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const toggledSession = await sessionRepo.getActive(
        session.id,
        RollSessionStateDataSchema,
        userId
      );
      expect(toggledSession.state.showSelectRerollMenu).toBe(true);

      // 2. Submit selection of normal die #0 (face 2) and hunger die #0 (face 1)
      const envelope = await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.SelectRerollMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: ["normal:0:2", "secondary:0:1"],
        },
      } as unknown as InterfaceContext);

      expect(envelope.kind).toBe("message");
      if (envelope.kind === "message") {
        expect(envelope.primary.ephemeral).toBe(false);
        expect(envelope.primary.components.length).toBeGreaterThan(0);
        expect(envelope.followUps).toHaveLength(0);
      }

      const updatedVampire = (await characterRepo.findById(
        vampire.id
      )) as Vampire5thData;
      // 1 Superficial Willpower damage was incurred
      expect(updatedVampire.willpower.superficial).toBe(1);

      const afterSession = await sessionRepo.getActive(
        session.id,
        RollSessionStateDataSchema,
        userId
      );
      expect(afterSession.state.canWillpowerReroll).toBe(true);
      expect(afterSession.state.rerollCount).toBe(1);
      expect(afterSession.state.showSelectRerollMenu).toBe(false);
      expect(afterSession.state.rerollDiffText).toContain("**Reroll #1:**");
      expect(afterSession.state.rerollHungerWarning).toContain("Hunger");
      expect(afterSession.state.lastRollTitle).toBe(originalTitle);
    });

    it("should perform up to 3 Willpower rerolls preserving card title and accumulating reroll history", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const coordinator = new RollCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo
      );

      const originalTitle = "Pool 6 | Hunger 2 | Diff 3";

      const session = await sessionRepo.create(
        {
          userId,
          handlerId: ROLL_HANDLER_ID,
          step: "result",
          state: {
            rollerName: "Mortal",
            rollerType: DiceRollerType.V5,
            basePool: 4,
            secondaryDice: 2,
            difficulty: 3,
            lastNormalDice: [2, 3, 5, 8],
            lastSecondaryDice: [7, 10],
            originalNormalDice: [2, 3, 5, 8],
            originalSecondaryDice: [7, 10],
            lastTotalSuccesses: 3,
            lastRollTitle: originalTitle,
            canWillpowerReroll: true,
            rerollCount: 0,
            rerollHistory: [],
            totalHungerRerolled: 0,
          },
        },
        RollSessionStateDataSchema
      );

      // --- Reroll #1 ---
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.WillpowerReroll
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const updated1 = await sessionRepo.getActive(
        session.id,
        RollSessionStateDataSchema,
        userId
      );

      expect(updated1.state.canWillpowerReroll).toBe(true);
      expect(updated1.state.rerollCount).toBe(1);
      expect(updated1.state.lastRollTitle).toBe(originalTitle);
      expect(updated1.state.rerollDiffText).toContain("**Reroll #1:**");

      // --- Reroll #2 ---
      // Force at least one failed die if all became successes
      updated1.state.lastNormalDice = [2, 3, 5, 8];
      await sessionRepo.update(
        session.id,
        { state: updated1.state },
        RollSessionStateDataSchema
      );

      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.WillpowerReroll
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const updated2 = await sessionRepo.getActive(
        session.id,
        RollSessionStateDataSchema,
        userId
      );

      expect(updated2.state.canWillpowerReroll).toBe(true);
      expect(updated2.state.rerollCount).toBe(2);
      expect(updated2.state.rerollDiffText).toContain("**Reroll #1:**");
      expect(updated2.state.rerollDiffText).toContain("**Reroll #2:**");

      // --- Reroll #3 ---
      updated2.state.lastNormalDice = [2, 3, 5, 8];
      await sessionRepo.update(
        session.id,
        { state: updated2.state },
        RollSessionStateDataSchema
      );

      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            ROLL_HANDLER_ID,
            session.id,
            RollControl.WillpowerReroll
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => false,
        },
      } as unknown as InterfaceContext);

      const updated3 = await sessionRepo.getActive(
        session.id,
        RollSessionStateDataSchema,
        userId
      );

      expect(updated3.state.canWillpowerReroll).toBe(true);
      expect(updated3.state.rerollCount).toBe(3);
      expect(updated3.state.rerollDiffText).toContain("**Reroll #1:**");
      expect(updated3.state.rerollDiffText).toContain("**Reroll #2:**");
      expect(updated3.state.rerollDiffText).toContain("**Reroll #3:**");

      // --- Reroll #4 (should reject with UserError) ---
      await expect(
        coordinator.handleInterface({
          interaction: {
            user: { id: userId },
            customId: encodeSessionCustomId(
              ROLL_HANDLER_ID,
              session.id,
              RollControl.WillpowerReroll
            ),
            isStringSelectMenu: () => false,
            isModalSubmit: () => false,
          },
        } as unknown as InterfaceContext)
      ).rejects.toThrow(UserError);
    });
  });

  describe("CharacterCoordinator Overhauled Dropdowns & Ephemeral-First Roll Broadcasts", () => {
    const userId = generateSnowflake();

    it("should handle dedicated Health, Willpower, Splat Tracker menus, Totals modal, and emit public follow-up on Rouse Check", async () => {
      const sessionRepo = new InMemorySessionRepo();
      const characterRepo = new InMemoryCharacterRepo();
      const coordinator = new CharacterCoordinator(
        sessionRepo as unknown as InteractionSessionRepository,
        characterRepo
      );

      const v5 = await characterRepo.create(
        CharacterFactory.createDefaultData({
          userId,
          name: "Lasombra Elder",
          splat: Splat.Vampire5th,
        })
      );

      const createSpy = jest.spyOn(sessionRepo, "create");
      await coordinator.execute({
        interaction: {
          user: { id: userId },
          options: { getString: () => "Lasombra Elder" },
        },
      } as unknown as CommandContext);

      const session = await createSpy.mock.results[0]?.value;

      // 1. Health Tracker Dropdown: Take 1 Superficial Damage
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            "character",
            session.id,
            CharacterControl.HealthTrackerMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: [CharacterHealthAction.TakeSuperficial],
        },
      } as unknown as InterfaceContext);

      let current = (await characterRepo.findById(v5.id)) as Vampire5thData;
      expect(current.health.superficial).toBe(1);

      // 2. Willpower Tracker Dropdown: Take 1 Superficial Willpower
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            "character",
            session.id,
            CharacterControl.WillpowerTrackerMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: [CharacterWillpowerAction.TakeSuperficial],
        },
      } as unknown as InterfaceContext);

      current = (await characterRepo.findById(v5.id)) as Vampire5thData;
      expect(current.willpower.superficial).toBe(1);

      // 3. Splat Tracker Dropdown: Add 1 Stain
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            "character",
            session.id,
            CharacterControl.SplatTrackerMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: [CharacterSplatTrackerAction.AddStain],
        },
      } as unknown as InterfaceContext);

      current = (await characterRepo.findById(v5.id)) as Vampire5thData;
      expect(current.humanity.stains).toBe(1);

      // 4. Submit Tracker Totals Modal (Health = 8, Willpower = 7)
      await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            "character",
            session.id,
            CharacterControl.EditTrackerTotalsModal
          ),
          isStringSelectMenu: () => false,
          isModalSubmit: () => true,
          fields: {
            getTextInputValue: (f: string) => (f === "healthTotal" ? "8" : "7"),
          },
        },
      } as unknown as InterfaceContext);

      current = (await characterRepo.findById(v5.id)) as Vampire5thData;
      expect(current.health.total).toBe(8);
      expect(current.willpower.total).toBe(7);

      // 5. Rolling Quick Action: Rouse Check -> updates ephemeral primary first, emits public follow-up second!
      const rouseEnv = await coordinator.handleInterface({
        interaction: {
          user: { id: userId },
          customId: encodeSessionCustomId(
            "character",
            session.id,
            CharacterControl.QuickActionMenu
          ),
          isStringSelectMenu: () => true,
          isModalSubmit: () => false,
          values: [CharacterQuickAction.RouseCheck],
        },
      } as unknown as InterfaceContext);

      expect(rouseEnv.kind).toBe("message");
      if (rouseEnv.kind === "message") {
        expect(rouseEnv.primary.ephemeral).toBe(true);
        expect(rouseEnv.followUps).toHaveLength(1);
        expect(rouseEnv.followUps[0]?.ephemeral).toBe(false);
      }
    });
  });
});
