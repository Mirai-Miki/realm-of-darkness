import type {
  ChronicleData,
  IChronicleRepository,
  IStorytellerRepository,
  IUserRepository,
  Snowflake,
  UserData,
} from "@realm/common";
import type { InteractionSessionRepository } from "@realm/repositories";
import type { UserSelectMenuInteraction } from "discord.js";
import { renderEngine, type NormalizedRenderEnvelope } from "../../../ui";
import {
  ChronicleSessionStateDataSchema,
  ChronicleWorkflowStep,
  type ChronicleSessionStateData,
} from "../chronicle-session.definitions";
import { ManageStorytellersRecipe } from "../chronicle.recipes";

/**
 * Action handler for managing Storyteller roles and user delegations for a Chronicle.
 */
export class ManageStorytellersAction {
  private readonly chronicleRepo: IChronicleRepository;
  private readonly storytellerRepo: IStorytellerRepository;
  private readonly userRepo: IUserRepository;
  private readonly sessionRepo: InteractionSessionRepository;

  /**
   * Initializes the ManageStorytellersAction handler.
   */
  constructor(
    chronicleRepo: IChronicleRepository,
    storytellerRepo: IStorytellerRepository,
    userRepo: IUserRepository,
    sessionRepo: InteractionSessionRepository
  ) {
    this.chronicleRepo = chronicleRepo;
    this.storytellerRepo = storytellerRepo;
    this.userRepo = userRepo;
    this.sessionRepo = sessionRepo;
  }

  /**
   * Resolves or provisions a `User` entity from a Discord User ID.
   */
  public async resolveTargetUser(
    interaction: UserSelectMenuInteraction,
    discordId: Snowflake
  ): Promise<UserData> {
    const existing = await this.userRepo.findByDiscordId(discordId);
    if (existing) {
      return existing;
    }

    const discordUser =
      interaction.users.get(discordId) ??
      (await interaction.client.users.fetch(discordId).catch(() => null));

    return this.userRepo.upsertFromDiscordProfile({
      discordId,
      displayName:
        discordUser?.displayName ?? discordUser?.username ?? "Storyteller",
      avatarUrl: discordUser?.displayAvatarURL() ?? "",
    });
  }

  /**
   * Retrieves all Discord Snowflake IDs for assigned individual Storytellers of a chronicle.
   */
  public async getChronicleStorytellerDiscordIds(
    chronicleId: Snowflake
  ): Promise<Snowflake[]> {
    const stUsers = await this.storytellerRepo.findByChronicle(chronicleId);
    const userIds = [...new Set(stUsers.map((s) => s.userId))];
    if (userIds.length === 0) {
      return [];
    }
    const users = await this.userRepo.findManyByIds(userIds);
    return users
      .map((u) => u?.discordId)
      .filter((id): id is string => Boolean(id));
  }

  /**
   * Opens the Manage Storytellers screen.
   */
  public async open(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    activeChronicle: ChronicleData
  ): Promise<NormalizedRenderEnvelope> {
    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      history: [...sessionState.history, ChronicleWorkflowStep.Dashboard],
    };

    const updated = await this.sessionRepo.update(
      sessionId,
      {
        step: ChronicleWorkflowStep.ManageStorytellers,
        state: nextState,
      },
      ChronicleSessionStateDataSchema
    );

    const stDiscordIds = await this.getChronicleStorytellerDiscordIds(
      activeChronicle.id
    );

    return renderEngine.build(ManageStorytellersRecipe, {
      sessionId: updated.id,
      activeChronicle,
      storytellerDiscordIds: stDiscordIds,
    });
  }

  /**
   * Toggles a Discord role as a Storyteller role on the active chronicle.
   */
  public async toggleRole(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    activeChronicle: ChronicleData,
    selectedRoleId: Snowflake
  ): Promise<NormalizedRenderEnvelope> {
    const existingRoles = activeChronicle.storytellerRoleIds;
    const exists = existingRoles.includes(selectedRoleId);
    const updatedRoles = exists
      ? existingRoles.filter((r) => r !== selectedRoleId)
      : [...existingRoles, selectedRoleId];

    const updatedChronicle = await this.chronicleRepo.update({
      id: activeChronicle.id,
      name: activeChronicle.name,
      storytellerRoleIds: updatedRoles,
    });

    const bannerText = exists
      ? `Removed Storyteller role <@&${selectedRoleId}>.`
      : `Added Storyteller role <@&${selectedRoleId}>.`;

    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      lastActionBanner: bannerText,
    };

    await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      ChronicleSessionStateDataSchema
    );

    const stDiscordIds = await this.getChronicleStorytellerDiscordIds(
      updatedChronicle.id
    );

    return renderEngine.build(ManageStorytellersRecipe, {
      sessionId,
      activeChronicle: updatedChronicle,
      storytellerDiscordIds: stDiscordIds,
    });
  }

  /**
   * Toggles an individual Discord user as a Storyteller on the active chronicle.
   */
  public async toggleUser(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    activeChronicle: ChronicleData,
    guildDiscordId: Snowflake,
    interaction: UserSelectMenuInteraction,
    selectedDiscordId: Snowflake
  ): Promise<NormalizedRenderEnvelope> {
    const targetUser = await this.resolveTargetUser(
      interaction,
      selectedDiscordId
    );

    const isCurrentlySt = await this.storytellerRepo.check(
      activeChronicle.id,
      targetUser.id
    );

    if (isCurrentlySt) {
      await this.storytellerRepo.revokeAllForUser(
        activeChronicle.id,
        targetUser.id
      );
    } else {
      await this.storytellerRepo.grant({
        userId: targetUser.id,
        chronicleId: activeChronicle.id,
        provider: guildDiscordId,
      });
    }

    const bannerText = isCurrentlySt
      ? `Revoked Storyteller status from <@${selectedDiscordId}>.`
      : `Granted Storyteller status to <@${selectedDiscordId}>.`;

    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      lastActionBanner: bannerText,
    };

    await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      ChronicleSessionStateDataSchema
    );

    const stDiscordIds = await this.getChronicleStorytellerDiscordIds(
      activeChronicle.id
    );

    return renderEngine.build(ManageStorytellersRecipe, {
      sessionId,
      activeChronicle,
      storytellerDiscordIds: stDiscordIds,
    });
  }
}
