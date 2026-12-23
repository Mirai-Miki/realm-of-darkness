import {
  CharacterNameSchema,
  ChronicleGame,
  DiceRollerType,
  DiceRollerTypeSchema,
  RealmError,
  Splat,
  UserError,
  resolveDiceRollerFromGame,
} from "@realm/common";
import {
  CharacterRepository,
  ChronicleRepository,
  DiscordGuildChronicleRepository,
  InteractionSessionRepository,
} from "@realm/repositories";
import { logger } from "@realm/logger";
import {
  Coordinator,
  buildSlashCommandFromMdx,
  decodeSessionCustomId,
} from "../../framework";
import { renderEngine } from "../../ui";
import {
  ROLL_HANDLER_ID,
  RollControl,
  RollSessionStateDataSchema,
  RollWorkflowStep,
  SpecialRollType,
  SpecialRollTypeSchema,
} from "./roll-session.definitions";
import { GeneralDiceModalRecipe, RollBuilderRecipe } from "./roll.recipes";
import {
  ExecuteAdHocSpecialAction,
  ExecuteMainRollAction,
  ExecuteRerollAction,
  ExecuteSpecialRollAction,
  RollBuilderControlsAction,
} from "./actions";
import { getDefaultEffectDefinitionProvider } from "../core/effect-provider.service";
import type {
  AutocompleteContext,
  CommandContext,
  InterfaceContext,
} from "../../framework";
import type {
  CharacterData,
  ICharacterRepository,
  IChronicleRepository,
  IDiscordGuildChronicleRepository,
  Snowflake,
} from "@realm/common";
import type { NormalizedRenderEnvelope } from "../../ui";
import type { RollSessionStateData } from "./roll-session.definitions";

/**
 * Maps a character `Splat` to its corresponding `DiceRollerType`.
 *
 * @param splat - Character splat identifier
 * @returns Resolved `DiceRollerType`
 */
export function resolveRollerTypeFromSplat(splat: Splat): DiceRollerType {
  switch (splat) {
    case Splat.Vampire5th:
    case Splat.Human5th:
    case Splat.Ghoul5th:
      return DiceRollerType.V5;
    case Splat.Werewolf5th:
      return DiceRollerType.W5;
    case Splat.Hunter5th:
      return DiceRollerType.H5;
    default:
      return DiceRollerType.Wod20;
  }
}

/**
 * Unified Coordinator for the context-sensitive `/roll` command.
 *
 * Consolidates all dice workflows into an interactive, ephemeral builder with:
 * - Trait-based pool resolution for stored characters or raw pools for ad-hoc rolls.
 * - Modular action delegation for pool rolls, tabletop special checks, and rerolls.
 * - Ephemeral-first character updates followed by public dice roll broadcasts.
 */
export class RollCoordinator extends Coordinator {
  /**
   * Command definition loaded directly from `roll.mdx`.
   */
  public readonly data = buildSlashCommandFromMdx(ROLL_HANDLER_ID);

  private readonly sessionRepo: InteractionSessionRepository;
  private readonly characterRepo: ICharacterRepository;
  private readonly chronicleRepo: IChronicleRepository;
  private readonly linkRepo: IDiscordGuildChronicleRepository;
  private readonly mainRollAction: ExecuteMainRollAction;
  private readonly specialRollAction: ExecuteSpecialRollAction;
  private readonly rerollAction: ExecuteRerollAction;
  private readonly builderControlsAction: RollBuilderControlsAction;
  private readonly adHocSpecialAction: ExecuteAdHocSpecialAction;

  /**
   * Creates a new `RollCoordinator` instance.
   */
  constructor(
    sessionRepo?: InteractionSessionRepository,
    characterRepo?: ICharacterRepository,
    chronicleRepo?: IChronicleRepository,
    linkRepo?: IDiscordGuildChronicleRepository,
    mainRollAction?: ExecuteMainRollAction,
    specialRollAction?: ExecuteSpecialRollAction,
    rerollAction?: ExecuteRerollAction,
    builderControlsAction?: RollBuilderControlsAction,
    adHocSpecialAction?: ExecuteAdHocSpecialAction
  ) {
    super();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.chronicleRepo = chronicleRepo ?? new ChronicleRepository();
    this.linkRepo = linkRepo ?? new DiscordGuildChronicleRepository();
    this.mainRollAction =
      mainRollAction ??
      new ExecuteMainRollAction(
        undefined,
        this.characterRepo,
        this.sessionRepo,
        getDefaultEffectDefinitionProvider()
      );
    this.specialRollAction =
      specialRollAction ??
      new ExecuteSpecialRollAction(
        undefined,
        this.characterRepo,
        this.sessionRepo
      );
    this.rerollAction =
      rerollAction ??
      new ExecuteRerollAction(undefined, this.characterRepo, this.sessionRepo);
    this.builderControlsAction =
      builderControlsAction ??
      new RollBuilderControlsAction(this.sessionRepo, this.mainRollAction);
    this.adHocSpecialAction =
      adHocSpecialAction ?? new ExecuteAdHocSpecialAction();
  }

  /**
   * Resolves the acting user's Snowflake ID from `ctx.actor` or falls back to the Discord user ID.
   */
  private resolveActorId(
    ctx: CommandContext | InterfaceContext | AutocompleteContext
  ): Snowflake {
    return ctx.actor?.id ?? ctx.interaction.user.id;
  }

  /**
   * Resolves the default `DiceRollerType` for a guild from its active Chronicle configuration.
   */
  private async resolveGuildDefaultRoller(
    guildId?: Snowflake
  ): Promise<DiceRollerType> {
    if (!guildId) {
      return DiceRollerType.V5;
    }
    const links = await this.linkRepo.findByDiscordId(guildId);
    const firstLink = links[0];
    if (!firstLink) {
      return DiceRollerType.V5;
    }
    const chronicle = await this.chronicleRepo.findById(firstLink.chronicleId);
    if (!chronicle) {
      return DiceRollerType.V5;
    }
    return resolveDiceRollerFromGame(
      chronicle.defaultGame ?? ChronicleGame.Vampire5th
    );
  }

  /**
   * Calculates the effective dice pool delegating to `ExecuteMainRollAction`.
   */
  public calculateEffectivePool(
    state: RollSessionStateData,
    character?: CharacterData
  ): number {
    return this.mainRollAction.calculateEffectivePool(state, character);
  }

  /**
   * Executes `/roll name:<name> [roller:<roller>]` and opens the ephemeral Dice Pool Builder.
   *
   * @param ctx - The Discord command context
   * @returns Normalized render envelope for the ephemeral Dice Pool Builder
   */
  public async execute(ctx: CommandContext): Promise<NormalizedRenderEnvelope> {
    const { interaction, guild } = ctx;
    const rawName = interaction.options.getString("name", true);
    const rawRoller = interaction.options.getString("roller", false);

    const nameValidation = CharacterNameSchema.safeParse(rawName);
    if (!nameValidation.success) {
      throw new UserError(
        "Roller or character name must be between 2 and 50 characters."
      );
    }

    const rollerName = nameValidation.data;
    const userId = this.resolveActorId(ctx);
    const userCharacters = await this.characterRepo.findByUser(userId);
    const matchedCharacter = userCharacters.find(
      (c) => c.name.toLowerCase() === rollerName.toLowerCase()
    );

    let rollerType: DiceRollerType;
    if (rawRoller) {
      const parsedRoller = DiceRollerTypeSchema.safeParse(rawRoller);
      if (!parsedRoller.success) {
        throw new UserError("Invalid dice roller type selected.");
      }
      rollerType = parsedRoller.data;
    } else if (matchedCharacter) {
      rollerType = resolveRollerTypeFromSplat(matchedCharacter.splat);
    } else {
      rollerType = await this.resolveGuildDefaultRoller(
        guild?.discordId ?? interaction.guildId ?? undefined
      );
    }

    let initialSecondary = 0;
    if (matchedCharacter) {
      if (matchedCharacter.splat === Splat.Vampire5th) {
        initialSecondary = matchedCharacter.hunger;
      } else if (matchedCharacter.splat === Splat.Werewolf5th) {
        initialSecondary = matchedCharacter.rage;
      } else if (matchedCharacter.splat === Splat.Hunter5th) {
        initialSecondary = matchedCharacter.desperation;
      } else if (matchedCharacter.splat === Splat.Changeling20th) {
        initialSecondary = matchedCharacter.nightmare.temporary;
      }
    } else if (
      rollerType === DiceRollerType.V5 ||
      rollerType === DiceRollerType.W5 ||
      rollerType === DiceRollerType.H5
    ) {
      initialSecondary = 1;
    }

    const initialDifficulty = rollerType === DiceRollerType.Wod20 ? 6 : 1;

    const initialState = RollSessionStateDataSchema.parse({
      characterId: matchedCharacter?.id,
      rollerName: matchedCharacter?.name ?? rollerName,
      rollerType,
      splat: matchedCharacter?.splat,
      basePool: 4,
      secondaryDice: initialSecondary,
      difficulty: initialDifficulty,
      bloodSurge: rollerType === DiceRollerType.H5 ? true : false,
    });

    const session = await this.sessionRepo.create(
      {
        userId,
        handlerId: this.handlerId,
        step: RollWorkflowStep.Builder,
        state: initialState,
      },
      RollSessionStateDataSchema
    );

    logger.info("Opened context-sensitive /roll builder", {
      fields: {
        userId,
        rollerName: initialState.rollerName,
        rollerType,
        characterId: matchedCharacter?.id ?? "ad-hoc",
        sessionId: session.id,
      },
    });

    const effectivePool = this.calculateEffectivePool(
      session.state,
      matchedCharacter
    );

    return renderEngine.build(RollBuilderRecipe, {
      sessionId: session.id,
      state: session.state,
      character: matchedCharacter,
      effectivePool,
    });
  }

  /**
   * Autocompletes the `name` option on `/roll` from the user's stored characters.
   */
  public override async autocomplete(ctx: AutocompleteContext): Promise<void> {
    const { interaction } = ctx;
    const focused = interaction.options.getFocused().toLowerCase();
    const userId = this.resolveActorId(ctx);

    const characters = await this.characterRepo.findByUser(userId);
    const matches = characters
      .filter((c) => c.name.toLowerCase().includes(focused))
      .slice(0, 25)
      .map((c) => ({
        name: `${c.name} (${c.splat})`,
        value: c.name,
      }));

    await interaction.respond(matches);
  }

  /**
   * Handles all interactive selects, buttons, and modals for `/roll`.
   */
  public async handleInterface(
    ctx: InterfaceContext
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    const { sessionId, control } = decodeSessionCustomId(interaction.customId);
    const userId = this.resolveActorId(ctx);

    const session = await this.sessionRepo.getActive(
      sessionId,
      RollSessionStateDataSchema,
      userId
    );

    const character = session.state.characterId
      ? ((await this.characterRepo.findById(session.state.characterId)) ??
        undefined)
      : undefined;

    // Check if user opened General Dice Modal from Special Rolls dropdown
    if (
      control === RollControl.SelectSpecialRollMenu &&
      interaction.isStringSelectMenu() &&
      interaction.values[0] === SpecialRollType.GeneralDiceModal
    ) {
      return renderEngine.build(GeneralDiceModalRecipe, {
        sessionId: session.id,
        count: session.state.basePool,
        sides: session.state.generalSides,
        modifier: session.state.modifier,
      });
    }

    if (control === RollControl.ExecuteRoll) {
      return this.mainRollAction.execute(session.id, session.state, character);
    }

    if (control === RollControl.SelectSpecialRollMenu) {
      if (!interaction.isStringSelectMenu()) {
        throw new RealmError("Expected StringSelectMenuInteraction");
      }
      const parsedSpecial = SpecialRollTypeSchema.safeParse(
        interaction.values[0]
      );
      if (!parsedSpecial.success) {
        throw new UserError("Invalid special roll selected.");
      }
      if (
        !character &&
        this.adHocSpecialAction.needsModal(parsedSpecial.data)
      ) {
        return this.adHocSpecialAction.buildModal(
          session.id,
          session.state,
          parsedSpecial.data
        );
      }
      return this.specialRollAction.execute(
        session.id,
        session.state,
        parsedSpecial.data,
        character
      );
    }

    if (
      control === RollControl.SubmitAdHocWakeModal ||
      control === RollControl.SubmitAdHocFrenzyModal ||
      control === RollControl.SubmitAdHocRemorseModal ||
      control === RollControl.SubmitAdHocMendModal
    ) {
      return this.adHocSpecialAction.handleModalSubmit(
        ctx,
        session.id,
        session.state,
        control,
        this.specialRollAction
      );
    }

    if (control === RollControl.SelectRerollMenu) {
      if (!interaction.isStringSelectMenu()) {
        throw new RealmError("Expected StringSelectMenuInteraction");
      }
      return this.rerollAction.executeSelective(
        session.id,
        session.state,
        interaction.values,
        character
      );
    }

    if (
      control === RollControl.WillpowerReroll ||
      control === RollControl.RageWillpowerReroll ||
      control === RollControl.ApplyBrutalGain ||
      control === RollControl.ResolveOverreach ||
      control === RollControl.ResolveDespair
    ) {
      return this.rerollAction.executePostRollAction(
        session.id,
        session.state,
        control,
        character
      );
    }

    return this.builderControlsAction.handle(
      ctx,
      session.id,
      control as RollControl,
      session.state,
      character
    );
  }
}

/**
 * Exported singleton instance for automatic registration by the framework `Loader`.
 */
export const rollCoordinator = new RollCoordinator();
