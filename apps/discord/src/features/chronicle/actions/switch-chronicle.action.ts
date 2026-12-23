import type {
  ChronicleData,
  IChronicleRepository,
  IDiscordGuildChronicleRepository,
  Snowflake,
} from "@realm/common";
import { ChronicleGameSchema, UserError } from "@realm/common";
import type { InteractionSessionRepository } from "@realm/repositories";
import { renderEngine, type NormalizedRenderEnvelope } from "../../../ui";
import {
  ChronicleSessionStateDataSchema,
  ChronicleWorkflowStep,
  type ChronicleSessionStateData,
} from "../chronicle-session.definitions";
import {
  SelectActiveChronicleRecipe,
  SelectVersionRecipe,
} from "../chronicle.recipes";

/**
 * Action handler for switching the active chronicle and changing default game systems.
 */
export class SwitchChronicleAction {
  private readonly chronicleRepo: IChronicleRepository;
  private readonly linkRepo: IDiscordGuildChronicleRepository;
  private readonly sessionRepo: InteractionSessionRepository;

  /**
   * Initializes the SwitchChronicleAction handler.
   */
  constructor(
    chronicleRepo: IChronicleRepository,
    linkRepo: IDiscordGuildChronicleRepository,
    sessionRepo: InteractionSessionRepository
  ) {
    this.chronicleRepo = chronicleRepo;
    this.linkRepo = linkRepo;
    this.sessionRepo = sessionRepo;
  }

  /**
   * Opens the screen allowing the user to select which linked chronicle is active.
   */
  public async openSwitchMenu(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    guildDiscordId: Snowflake
  ): Promise<NormalizedRenderEnvelope> {
    const links = await this.linkRepo.findByDiscordId(guildDiscordId);
    const linkedChronicles = await this.chronicleRepo.findManyByIds(
      links.map((l) => l.chronicleId)
    );

    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      history: [...sessionState.history, ChronicleWorkflowStep.Dashboard],
    };

    const updated = await this.sessionRepo.update(
      sessionId,
      {
        step: ChronicleWorkflowStep.SelectActiveChronicle,
        state: nextState,
      },
      ChronicleSessionStateDataSchema
    );

    return renderEngine.build(SelectActiveChronicleRecipe, {
      sessionId: updated.id,
      activeChronicleId: updated.state.activeChronicleId,
      chronicles: linkedChronicles,
    });
  }

  /**
   * Handles user selecting a different chronicle from the dropdown.
   */
  public async handleSwitchSelection(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    selectedId: Snowflake
  ): Promise<{
    nextState: ChronicleSessionStateData;
    selected: ChronicleData;
  }> {
    const selected = await this.chronicleRepo.findById(selectedId);
    if (!selected) {
      throw new UserError("Selected chronicle not found.");
    }

    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      activeChronicleId: selected.id,
      lastActionBanner: `Switched active chronicle to **${selected.name}**.`,
      history: [],
    };

    await this.sessionRepo.update(
      sessionId,
      { step: ChronicleWorkflowStep.Dashboard, state: nextState },
      ChronicleSessionStateDataSchema
    );

    return { nextState, selected };
  }

  /**
   * Opens the game system version selector screen.
   */
  public async openVersionMenu(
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
      { step: ChronicleWorkflowStep.SelectVersion, state: nextState },
      ChronicleSessionStateDataSchema
    );

    return renderEngine.build(SelectVersionRecipe, {
      sessionId: updated.id,
      currentGame: activeChronicle.defaultGame,
    });
  }

  /**
   * Updates the chronicle's default game edition.
   */
  public async handleVersionSelection(
    sessionId: Snowflake,
    sessionState: ChronicleSessionStateData,
    activeChronicle: ChronicleData,
    rawGame: string
  ): Promise<{
    nextState: ChronicleSessionStateData;
    updatedChronicle: ChronicleData;
  }> {
    const parsedGame = ChronicleGameSchema.safeParse(rawGame);
    if (!parsedGame.success) {
      throw new UserError("Invalid game system selected.");
    }

    const updatedChronicle = await this.chronicleRepo.update({
      id: activeChronicle.id,
      name: activeChronicle.name,
      defaultGame: parsedGame.data,
    });

    const nextState: ChronicleSessionStateData = {
      ...sessionState,
      lastActionBanner: `Updated default game system to **${parsedGame.data}**.`,
      history: [],
    };

    await this.sessionRepo.update(
      sessionId,
      { step: ChronicleWorkflowStep.Dashboard, state: nextState },
      ChronicleSessionStateDataSchema
    );

    return { nextState, updatedChronicle };
  }
}
