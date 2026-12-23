import {
  CharacterNameSchema,
  SplatSchema,
  UserError,
  RealmError,
} from "@realm/common";
import {
  CharacterRepository,
  InteractionSessionRepository,
} from "@realm/repositories";
import { CharacterFactory } from "@realm/core";
import { logger } from "@realm/logger";
import {
  Coordinator,
  buildSlashCommandFromMdx,
  decodeSessionCustomId,
} from "../../framework";
import { renderEngine } from "../../ui";
import {
  CharacterControl,
  CharacterHealthAction,
  CharacterQuickAction,
  CharacterSessionStateDataSchema,
  CharacterSheetTab,
  CharacterWillpowerAction,
  CharacterWorkflowStep,
} from "./character-session.definitions";
import {
  CHARACTER_HANDLER_ID,
  CharacterCancelledRecipe,
  CharacterDeleteConfirmRecipe,
  CharacterDeletedRecipe,
  CharacterEditorHomeRecipe,
  ConfirmCreateCharacterRecipe,
  CharacterTraitsRecipe,
  SelectSplatRecipe,
} from "./character.recipes";
import {
  CharacterEffectsAction,
  CharacterModalAction,
  CharacterQuickActionAction,
  CharacterTrackerAction,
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
  Snowflake,
} from "@realm/common";
import type { NormalizedRenderEnvelope } from "../../ui";

/**
 * Unified Coordinator for character creation, sheets, and tracker interactions.
 *
 * Decomposes complex tracker manipulations, quick actions, and modal processing
 * to dedicated action handlers while keeping orchestration thin and declarative.
 */
export class CharacterCoordinator extends Coordinator {
  /**
   * Command definition loaded directly from MDX.
   */
  public readonly data = buildSlashCommandFromMdx(CHARACTER_HANDLER_ID);

  private readonly sessionRepo: InteractionSessionRepository;
  private readonly characterRepo: ICharacterRepository;
  private readonly modalAction: CharacterModalAction;
  private readonly trackerAction: CharacterTrackerAction;
  private readonly effectsAction: CharacterEffectsAction;

  /**
   * Creates a new `CharacterCoordinator` instance.
   */
  constructor(
    sessionRepo?: InteractionSessionRepository,
    characterRepo?: ICharacterRepository,
    modalAction?: CharacterModalAction,
    trackerAction?: CharacterTrackerAction,
    effectsAction?: CharacterEffectsAction
  ) {
    super();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.modalAction =
      modalAction ??
      new CharacterModalAction(this.sessionRepo, this.characterRepo);
    const quickAction = new CharacterQuickActionAction();
    this.trackerAction =
      trackerAction ??
      new CharacterTrackerAction(
        this.sessionRepo,
        this.characterRepo,
        quickAction
      );
    this.effectsAction =
      effectsAction ??
      new CharacterEffectsAction(
        this.sessionRepo,
        this.characterRepo,
        getDefaultEffectDefinitionProvider()
      );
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
   * Loads an authoritative character from the repository by ID.
   */
  private async loadAuthoritativeCharacter(
    characterId?: Snowflake
  ): Promise<CharacterData> {
    if (!characterId) {
      throw new UserError("Character ID is missing from active session.");
    }
    const character = await this.characterRepo.findById(characterId);
    if (!character) {
      throw new UserError("Character could not be found.");
    }
    return character;
  }

  /**
   * Executes `/character name:<name>`. Opens the character sheet or creation prompt.
   */
  public async execute(ctx: CommandContext): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    const rawName = interaction.options.getString("name", true);

    const nameValidation = CharacterNameSchema.safeParse(rawName);
    if (!nameValidation.success) {
      throw new UserError(
        "Character name must be between 2 and 50 characters."
      );
    }

    const characterName = nameValidation.data;
    const userId = this.resolveActorId(ctx);
    const userCharacters = await this.characterRepo.findByUser(userId);
    const existing = userCharacters.find(
      (c) => c.name.toLowerCase() === characterName.toLowerCase()
    );

    if (existing) {
      const session = await this.sessionRepo.create(
        {
          userId,
          handlerId: this.handlerId,
          step: CharacterWorkflowStep.EditorHome,
          state: {
            characterId: existing.id,
            characterName: existing.name,
            splat: existing.splat,
            activeTab: CharacterSheetTab.Trackers,
          },
        },
        CharacterSessionStateDataSchema
      );

      logger.info("Opened character sheet", {
        fields: { userId, characterId: existing.id, sessionId: session.id },
      });

      return renderEngine.build(CharacterEditorHomeRecipe, {
        sessionId: session.id,
        character: existing,
        concept: session.state.concept,
        ambition: session.state.ambition,
      });
    }

    const session = await this.sessionRepo.create(
      {
        userId,
        handlerId: this.handlerId,
        step: CharacterWorkflowStep.ConfirmCreate,
        state: { characterName },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(ConfirmCreateCharacterRecipe, {
      sessionId: session.id,
      state: session.state,
    });
  }

  /**
   * Autocompletes the `name` option from the user's stored characters.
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
   * Handles all interactive selects, buttons, and modals for `/character`.
   */
  public async handleInterface(
    ctx: InterfaceContext
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    const { sessionId, control } = decodeSessionCustomId(interaction.customId);
    const userId = this.resolveActorId(ctx);

    const session = await this.sessionRepo.getActive(
      sessionId,
      CharacterSessionStateDataSchema,
      userId
    );

    // Check if the user selected the Bio Modal or Tracker Totals Modal from any dropdown
    if (interaction.isStringSelectMenu()) {
      const selectedVal = interaction.values[0];
      if (selectedVal === CharacterQuickAction.OpenBioModal) {
        return this.modalAction.openBioModal(session.id, session.state);
      }
      if (
        selectedVal === CharacterQuickAction.OpenTotalsModal ||
        selectedVal === CharacterHealthAction.OpenTotalsModal ||
        selectedVal === CharacterWillpowerAction.OpenTotalsModal
      ) {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        return this.modalAction.openTrackerTotalsModal(session.id, character);
      }
    }

    switch (control) {
      // Creation Wizard
      case CharacterControl.ConfirmCreateYes: {
        const updated = await this.sessionRepo.update(
          session.id,
          { step: CharacterWorkflowStep.SelectSplat },
          CharacterSessionStateDataSchema
        );
        return renderEngine.build(SelectSplatRecipe, {
          sessionId: updated.id,
          state: updated.state,
        });
      }

      case CharacterControl.ConfirmCreateCancel: {
        await this.sessionRepo.delete(session.id);
        return renderEngine.build(CharacterCancelledRecipe, {
          characterName: session.state.characterName,
        });
      }

      case CharacterControl.SelectSplatMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenu for splat selection");
        }
        const parsedSplat = SplatSchema.safeParse(interaction.values[0]);
        if (!parsedSplat.success) {
          throw new UserError("Please select a valid character game line.");
        }

        const defaultData = CharacterFactory.createDefaultData({
          userId,
          name: session.state.characterName,
          splat: parsedSplat.data,
        });
        const created = await this.characterRepo.create(defaultData);

        const updated = await this.sessionRepo.update(
          session.id,
          {
            step: CharacterWorkflowStep.EditorHome,
            state: {
              ...session.state,
              characterId: created.id,
              splat: created.splat,
              activeTab: CharacterSheetTab.Trackers,
              lastActionBanner: `✨ Created **${created.name}**! Use the controls below to manage your sheet.`,
            },
          },
          CharacterSessionStateDataSchema
        );

        return renderEngine.build(CharacterEditorHomeRecipe, {
          sessionId: updated.id,
          character: created,
          concept: updated.state.concept,
          ambition: updated.state.ambition,
          bannerText: updated.state.lastActionBanner,
        });
      }

      // Sheet Tab Navigation
      case CharacterControl.TabTrackers: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        const updated = await this.sessionRepo.update(
          session.id,
          {
            step: CharacterWorkflowStep.EditorHome,
            state: { ...session.state, activeTab: CharacterSheetTab.Trackers },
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

      case CharacterControl.TabTraits: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        const resolvedSheet =
          await this.effectsAction.resolveCharacterSheet(character);
        const updated = await this.sessionRepo.update(
          session.id,
          {
            step: CharacterWorkflowStep.TraitsTab,
            state: { ...session.state, activeTab: CharacterSheetTab.Traits },
          },
          CharacterSessionStateDataSchema
        );

        return renderEngine.build(CharacterTraitsRecipe, {
          sessionId: updated.id,
          character,
          resolvedSheet,
          concept: updated.state.concept,
          ambition: updated.state.ambition,
          bannerText: updated.state.lastActionBanner,
        });
      }

      case CharacterControl.TabEffects: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        return this.effectsAction.openEffectsTab(
          session.id,
          session.state,
          character
        );
      }

      case CharacterControl.ToggleEffectMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenu for effect toggle");
        }
        const effectId = interaction.values[0];
        if (!effectId) {
          throw new UserError("Please select an effect to toggle.");
        }
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        return this.effectsAction.toggleEffect(
          session.id,
          session.state,
          character,
          effectId
        );
      }

      case CharacterControl.TabDelete: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        const updated = await this.sessionRepo.update(
          session.id,
          {
            step: CharacterWorkflowStep.DeleteConfirm,
            state: { ...session.state, activeTab: CharacterSheetTab.Delete },
          },
          CharacterSessionStateDataSchema
        );

        return renderEngine.build(CharacterDeleteConfirmRecipe, {
          sessionId: updated.id,
          character,
          concept: updated.state.concept,
          ambition: updated.state.ambition,
        });
      }

      // Character Deletion
      case CharacterControl.DeleteConfirmYes: {
        if (session.state.characterId) {
          await this.characterRepo.delete(session.state.characterId);
        }
        await this.sessionRepo.delete(session.id);
        return renderEngine.build(CharacterDeletedRecipe, {
          characterName: session.state.characterName,
        });
      }

      case CharacterControl.DeleteConfirmCancel: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        const updated = await this.sessionRepo.update(
          session.id,
          {
            step: CharacterWorkflowStep.EditorHome,
            state: { ...session.state, activeTab: CharacterSheetTab.Trackers },
          },
          CharacterSessionStateDataSchema
        );

        return renderEngine.build(CharacterEditorHomeRecipe, {
          sessionId: updated.id,
          character,
          concept: updated.state.concept,
          ambition: updated.state.ambition,
        });
      }

      // Modals
      case CharacterControl.EditBioModal: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        return this.modalAction.submitBioModal(
          ctx,
          session.id,
          session.state,
          character
        );
      }

      case CharacterControl.EditTrackerTotalsModal: {
        const character = await this.loadAuthoritativeCharacter(
          session.state.characterId
        );
        return this.modalAction.submitTrackerTotalsModal(
          ctx,
          session.id,
          session.state,
          character
        );
      }

      // Trackers and Quick Actions
      default: {
        const selectValue = interaction.isStringSelectMenu()
          ? interaction.values[0]
          : undefined;
        return this.trackerAction.handleTrackerAction(
          session.id,
          session.state,
          control ?? "",
          selectValue
        );
      }
    }
  }
}

/**
 * Exported singleton instance for automatic registration by the framework `Loader`.
 */
export const characterCoordinator = new CharacterCoordinator();
