import { RealmError, UserError } from "@realm/common";
import type {
  CharacterData,
  ICharacterRepository,
  Snowflake,
} from "@realm/common";
import { Character20th, Character5th, CharacterFactory } from "@realm/core";
import type { InteractionSessionRepository } from "@realm/repositories";
import { renderEngine } from "../../../ui";
import type { InterfaceContext } from "../../../framework";
import {
  CharacterSessionStateDataSchema,
  type CharacterSessionStateData,
} from "../character-session.definitions";
import {
  CharacterEditorHomeRecipe,
  EditCharacterBioModalRecipe,
  EditCharacterTrackerTotalsModalRecipe,
} from "../character.recipes";
import type { NormalizedRenderEnvelope } from "../../../ui";

/**
 * Action handler for opening and processing Character Bio and Tracker Totals modals.
 */
export class CharacterModalAction {
  private readonly sessionRepo: InteractionSessionRepository;
  private readonly characterRepo: ICharacterRepository;

  /**
   * Initializes the CharacterModalAction.
   */
  constructor(
    sessionRepo: InteractionSessionRepository,
    characterRepo: ICharacterRepository
  ) {
    this.sessionRepo = sessionRepo;
    this.characterRepo = characterRepo;
  }

  /**
   * Builds the Edit Bio modal response envelope.
   */
  public openBioModal(
    sessionId: Snowflake,
    state: CharacterSessionStateData
  ): NormalizedRenderEnvelope {
    return renderEngine.build(EditCharacterBioModalRecipe, {
      sessionId,
      characterName: state.characterName,
      concept: state.concept,
      ambition: state.ambition,
    });
  }

  /**
   * Builds the Edit Tracker Totals modal response envelope.
   */
  public openTrackerTotalsModal(
    sessionId: Snowflake,
    character: CharacterData
  ): NormalizedRenderEnvelope {
    return renderEngine.build(EditCharacterTrackerTotalsModalRecipe, {
      sessionId,
      characterName: character.name,
      healthTotal: character.health.total,
      willpowerTotal: character.willpower.total,
    });
  }

  /**
   * Submits the Bio modal, updating concept and ambition on the session.
   */
  public async submitBioModal(
    ctx: InterfaceContext,
    sessionId: Snowflake,
    state: CharacterSessionStateData,
    character: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    if (!interaction.isModalSubmit()) {
      throw new RealmError("Expected ModalSubmitInteraction for bio modal");
    }
    const concept = interaction.fields.getTextInputValue("concept").trim();
    const ambition = interaction.fields.getTextInputValue("ambition").trim();

    if (!concept || !ambition) {
      throw new UserError("Both Concept and Ambition are required.");
    }

    const updated = await this.sessionRepo.update(
      sessionId,
      {
        state: {
          ...state,
          concept,
          ambition,
          lastActionBanner:
            "✏️ Updated biography traits (**Concept** & **Ambition**).",
        },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(CharacterEditorHomeRecipe, {
      sessionId: updated.id,
      character,
      concept: updated.state.concept,
      ambition: updated.state.ambition,
      bannerText: updated.state.lastActionBanner,
    });
  }

  /**
   * Submits the Tracker Totals modal, updating max health and willpower on the character.
   */
  public async submitTrackerTotalsModal(
    ctx: InterfaceContext,
    sessionId: Snowflake,
    state: CharacterSessionStateData,
    character: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    if (!interaction.isModalSubmit()) {
      throw new RealmError(
        "Expected ModalSubmitInteraction for tracker totals modal"
      );
    }
    const rawHealth = Number.parseInt(
      interaction.fields.getTextInputValue("healthTotal").trim(),
      10
    );
    const rawWillpower = Number.parseInt(
      interaction.fields.getTextInputValue("willpowerTotal").trim(),
      10
    );

    if (
      Number.isNaN(rawHealth) ||
      rawHealth < 1 ||
      rawHealth > 20 ||
      Number.isNaN(rawWillpower) ||
      rawWillpower < 1 ||
      rawWillpower > 10
    ) {
      throw new UserError(
        "Health total must be between 1 and 20, and Willpower total must be between 1 and 10."
      );
    }

    const entity = CharacterFactory.create(character);
    if (entity instanceof Character5th || entity instanceof Character20th) {
      entity.setHealthTotal(rawHealth);
      entity.setWillpowerTotal(rawWillpower);
    }

    const updatedData = await this.characterRepo.update(entity.toData());
    const bannerText = `⚙️ Updated Max Tracker Totals (**Health: ${rawHealth}**, **Willpower: ${rawWillpower}**).`;

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      {
        state: { ...state, lastActionBanner: bannerText },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(CharacterEditorHomeRecipe, {
      sessionId: updatedSession.id,
      character: updatedData,
      concept: updatedSession.state.concept,
      ambition: updatedSession.state.ambition,
      bannerText: updatedSession.state.lastActionBanner,
    });
  }
}
