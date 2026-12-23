import {
  ChronicleRepository,
  DiscordGuildChronicleRepository,
  InteractionSessionRepository,
  StorytellerRepository,
  UserRepository,
} from "@realm/repositories";
import { RealmError, UserError } from "@realm/common";
import {
  Coordinator,
  buildSlashCommandFromMdx,
  decodeSessionCustomId,
} from "../../framework";
import { renderEngine } from "../../ui";
import {
  CheckStorytellerPermissionAction,
  CreateChronicleAction,
  DeleteChronicleAction,
  ManageStorytellersAction,
  SwitchChronicleAction,
} from "./actions";
import {
  CHRONICLE_HANDLER_ID,
  ChronicleDashboardRecipe,
  ConfirmDeleteChronicleRecipe,
  CreateChronicleModalRecipe,
} from "./chronicle.recipes";
import {
  ChronicleControl,
  ChronicleSessionStateDataSchema,
  ChronicleWorkflowStep,
} from "./chronicle-session.definitions";
import type { CommandContext, InterfaceContext } from "../../framework";
import type {
  ChronicleData,
  IChronicleRepository,
  IDiscordGuildChronicleRepository,
  IStorytellerRepository,
  IUserRepository,
  Snowflake,
} from "@realm/common";
import type { NormalizedRenderEnvelope } from "../../ui";
import type { ChronicleSessionStateData } from "./chronicle-session.definitions";

/**
 * Unified Coordinator for the `/chronicle` command and all interactive
 * chronicle settings screens, modal dialogs, and component interactions.
 */
export class ChronicleCoordinator extends Coordinator {
  public readonly data = buildSlashCommandFromMdx(CHRONICLE_HANDLER_ID);

  private readonly sessionRepo: InteractionSessionRepository;
  private readonly chronicleRepo: IChronicleRepository;
  private readonly linkRepo: IDiscordGuildChronicleRepository;
  private readonly storytellerRepo: IStorytellerRepository;
  private readonly userRepo: IUserRepository;
  private readonly checkStorytellerAction: CheckStorytellerPermissionAction;
  private readonly createChronicleAction: CreateChronicleAction;
  private readonly deleteChronicleAction: DeleteChronicleAction;
  private readonly manageStorytellersAction: ManageStorytellersAction;
  private readonly switchChronicleAction: SwitchChronicleAction;

  /**
   * Initializes the ChronicleCoordinator with required repositories and actions.
   */
  constructor(
    sessionRepo?: InteractionSessionRepository,
    chronicleRepo?: IChronicleRepository,
    linkRepo?: IDiscordGuildChronicleRepository,
    storytellerRepo?: IStorytellerRepository,
    userRepo?: IUserRepository,
    checkStorytellerAction?: CheckStorytellerPermissionAction,
    createChronicleAction?: CreateChronicleAction,
    deleteChronicleAction?: DeleteChronicleAction,
    manageStorytellersAction?: ManageStorytellersAction,
    switchChronicleAction?: SwitchChronicleAction
  ) {
    super();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
    this.chronicleRepo = chronicleRepo ?? new ChronicleRepository();
    this.linkRepo = linkRepo ?? new DiscordGuildChronicleRepository();
    this.storytellerRepo = storytellerRepo ?? new StorytellerRepository();
    this.userRepo = userRepo ?? new UserRepository();

    this.checkStorytellerAction =
      checkStorytellerAction ??
      new CheckStorytellerPermissionAction(this.storytellerRepo);
    this.createChronicleAction =
      createChronicleAction ??
      new CreateChronicleAction(
        this.chronicleRepo,
        this.linkRepo,
        this.storytellerRepo
      );
    this.deleteChronicleAction =
      deleteChronicleAction ??
      new DeleteChronicleAction(
        this.chronicleRepo,
        this.linkRepo,
        this.createChronicleAction
      );
    this.manageStorytellersAction =
      manageStorytellersAction ??
      new ManageStorytellersAction(
        this.chronicleRepo,
        this.storytellerRepo,
        this.userRepo,
        this.sessionRepo
      );
    this.switchChronicleAction =
      switchChronicleAction ??
      new SwitchChronicleAction(
        this.chronicleRepo,
        this.linkRepo,
        this.sessionRepo
      );
  }

  /**
   * Executes the `/chronicle` slash command, bootstrapping a dashboard session.
   */
  public async execute(ctx: CommandContext): Promise<NormalizedRenderEnvelope> {
    const { interaction, actor, guild } = ctx;

    if (!interaction.guild || !guild) {
      throw new UserError("This command must be run inside a Discord server.");
    }

    const userId = actor?.id ?? interaction.user.id;
    const links = await this.linkRepo.findByDiscordId(guild.discordId);

    let activeChronicle: ChronicleData;
    if (links.length === 0) {
      activeChronicle = await this.createChronicleAction.execute({
        discordId: guild.discordId,
        name: interaction.guild.name,
        creatorUserId: userId,
      });
    } else {
      const firstLink = links[0];
      if (!firstLink) {
        throw new RealmError("Unexpected missing chronicle link index");
      }
      const existing = await this.chronicleRepo.findById(firstLink.chronicleId);
      if (!existing) {
        throw new UserError(
          "Linked chronicle record could not be found. Please contact support."
        );
      }
      activeChronicle = existing;
    }

    await this.checkStorytellerAction.execute(ctx, {
      chronicleId: activeChronicle.id,
      chronicleStorytellerRoleIds: activeChronicle.storytellerRoleIds,
    });

    const session = await this.sessionRepo.create(
      {
        userId,
        handlerId: this.handlerId,
        step: ChronicleWorkflowStep.Dashboard,
        state: {
          guildId: guild.discordId,
          activeChronicleId: activeChronicle.id,
          history: [],
        },
      },
      ChronicleSessionStateDataSchema
    );

    return this.renderDashboardEnvelope(
      session.id,
      session.state,
      activeChronicle
    );
  }

  /**
   * Handles all interactive buttons, selects, and modals for `/chronicle`.
   */
  public async handleInterface(
    ctx: InterfaceContext
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction, actor, guild } = ctx;

    if (!interaction.guild || !guild) {
      throw new UserError("Interaction must occur within a Discord server.");
    }

    const { sessionId, control } = decodeSessionCustomId(interaction.customId);
    const userId = actor?.id ?? interaction.user.id;

    const session = await this.sessionRepo.getActive(
      sessionId,
      ChronicleSessionStateDataSchema,
      userId
    );

    const activeChronicle = await this.chronicleRepo.findById(
      session.state.activeChronicleId
    );
    if (!activeChronicle) {
      throw new UserError("Active chronicle record not found.");
    }

    await this.checkStorytellerAction.execute(ctx, {
      chronicleId: activeChronicle.id,
      chronicleStorytellerRoleIds: activeChronicle.storytellerRoleIds,
    });

    switch (control) {
      case ChronicleControl.OpenCreateModal: {
        return renderEngine.build(CreateChronicleModalRecipe, {
          sessionId: session.id,
        });
      }

      case ChronicleControl.SubmitCreateModal: {
        if (!interaction.isModalSubmit()) {
          throw new RealmError("Expected ModalSubmitInteraction");
        }
        const chronicleName = interaction.fields
          .getTextInputValue("chronicleName")
          .trim();

        if (chronicleName.length < 2 || chronicleName.length > 50) {
          throw new UserError(
            "Chronicle name must be between 2 and 50 characters."
          );
        }

        const created = await this.createChronicleAction.execute({
          discordId: guild.discordId,
          name: chronicleName,
          creatorUserId: userId,
        });

        const nextState: ChronicleSessionStateData = {
          ...session.state,
          activeChronicleId: created.id,
          lastActionBanner: `✨ Created new chronicle **${created.name}**!`,
        };

        const updated = await this.sessionRepo.update(
          session.id,
          { step: ChronicleWorkflowStep.Dashboard, state: nextState },
          ChronicleSessionStateDataSchema
        );

        return this.renderDashboardEnvelope(updated.id, updated.state, created);
      }

      case ChronicleControl.OpenSwitchChronicle: {
        return this.switchChronicleAction.openSwitchMenu(
          session.id,
          session.state,
          guild.discordId
        );
      }

      case ChronicleControl.SwitchChronicleMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const selectedId = interaction.values[0];
        if (!selectedId) {
          throw new UserError("Please select a valid chronicle.");
        }
        const { nextState, selected } =
          await this.switchChronicleAction.handleSwitchSelection(
            session.id,
            session.state,
            selectedId
          );
        return this.renderDashboardEnvelope(session.id, nextState, selected);
      }

      case ChronicleControl.OpenVersionMenu: {
        return this.switchChronicleAction.openVersionMenu(
          session.id,
          session.state,
          activeChronicle
        );
      }

      case ChronicleControl.SelectVersionMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const selectedGame = interaction.values[0] ?? "";
        const { nextState, updatedChronicle } =
          await this.switchChronicleAction.handleVersionSelection(
            session.id,
            session.state,
            activeChronicle,
            selectedGame
          );
        return this.renderDashboardEnvelope(
          session.id,
          nextState,
          updatedChronicle
        );
      }

      case ChronicleControl.OpenStorytellers: {
        return this.manageStorytellersAction.open(
          session.id,
          session.state,
          activeChronicle
        );
      }

      case ChronicleControl.AddStorytellerRoleMenu: {
        if (!interaction.isRoleSelectMenu()) {
          throw new RealmError("Expected RoleSelectMenuInteraction");
        }
        const selectedRoleId = interaction.values[0];
        if (!selectedRoleId) {
          throw new UserError("Please select a role.");
        }
        return this.manageStorytellersAction.toggleRole(
          session.id,
          session.state,
          activeChronicle,
          selectedRoleId
        );
      }

      case ChronicleControl.AddStorytellerUserMenu: {
        if (!interaction.isUserSelectMenu()) {
          throw new RealmError("Expected UserSelectMenuInteraction");
        }
        const selectedDiscordId = interaction.values[0];
        if (!selectedDiscordId) {
          throw new UserError("Please select a user.");
        }
        return this.manageStorytellersAction.toggleUser(
          session.id,
          session.state,
          activeChronicle,
          guild.discordId,
          interaction,
          selectedDiscordId
        );
      }

      case ChronicleControl.OpenDeleteConfirm: {
        const links = await this.linkRepo.findByDiscordId(guild.discordId);
        const isLastChronicle = links.length <= 1;

        const nextState: ChronicleSessionStateData = {
          ...session.state,
          history: [...session.state.history, ChronicleWorkflowStep.Dashboard],
        };

        const updated = await this.sessionRepo.update(
          session.id,
          { step: ChronicleWorkflowStep.ConfirmDelete, state: nextState },
          ChronicleSessionStateDataSchema
        );

        return renderEngine.build(ConfirmDeleteChronicleRecipe, {
          sessionId: updated.id,
          chronicle: activeChronicle,
          isLastChronicle,
        });
      }

      case ChronicleControl.ConfirmDeleteCancel: {
        const nextState: ChronicleSessionStateData = {
          ...session.state,
          history: [],
        };

        const updated = await this.sessionRepo.update(
          session.id,
          { step: ChronicleWorkflowStep.Dashboard, state: nextState },
          ChronicleSessionStateDataSchema
        );

        return this.renderDashboardEnvelope(
          updated.id,
          updated.state,
          activeChronicle
        );
      }

      case ChronicleControl.ConfirmDeleteYes: {
        const deleteResult = await this.deleteChronicleAction.execute({
          discordId: guild.discordId,
          chronicleId: activeChronicle.id,
          guildName: interaction.guild.name,
          guildIconUrl: interaction.guild.iconURL() ?? undefined,
          userId,
        });

        const bannerText = deleteResult.reconstituted
          ? `🗑️ Deleted **${activeChronicle.name}**. As this was the only chronicle, a new default chronicle **${deleteResult.activeChronicle.name}** was created automatically.`
          : `🗑️ Deleted chronicle **${activeChronicle.name}**.`;

        const nextState: ChronicleSessionStateData = {
          ...session.state,
          activeChronicleId: deleteResult.activeChronicle.id,
          lastActionBanner: bannerText,
          history: [],
        };

        const updated = await this.sessionRepo.update(
          session.id,
          { step: ChronicleWorkflowStep.Dashboard, state: nextState },
          ChronicleSessionStateDataSchema
        );

        return this.renderDashboardEnvelope(
          updated.id,
          updated.state,
          deleteResult.activeChronicle
        );
      }

      case ChronicleControl.NavBack: {
        const history = [...session.state.history];
        const previousStep = history.pop() ?? ChronicleWorkflowStep.Dashboard;

        const nextState: ChronicleSessionStateData = {
          ...session.state,
          history,
        };

        const updated = await this.sessionRepo.update(
          session.id,
          { step: previousStep, state: nextState },
          ChronicleSessionStateDataSchema
        );

        return this.renderDashboardEnvelope(
          updated.id,
          updated.state,
          activeChronicle
        );
      }

      default:
        throw new RealmError("Unknown /chronicle interaction control", {
          fields: { control: control ?? "undefined" },
        });
    }
  }

  /**
   * Helper to build and render the Dashboard recipe with fresh metadata counts.
   */
  private async renderDashboardEnvelope(
    sessionId: Snowflake,
    state: ChronicleSessionStateData,
    chronicle: ChronicleData
  ): Promise<NormalizedRenderEnvelope> {
    const links = await this.linkRepo.findByDiscordId(state.guildId);
    const stUsers = await this.storytellerRepo.findByChronicle(chronicle.id);

    return renderEngine.build(ChronicleDashboardRecipe, {
      sessionId,
      state,
      activeChronicle: chronicle,
      linkedChroniclesCount: links.length,
      storytellerUsersCount: stUsers.length,
    });
  }
}

/**
 * Exported singleton instance for automatic registration by the framework `Loader`.
 */
export const chronicleCoordinator = new ChronicleCoordinator();
