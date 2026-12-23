/**
 * Action handler for the `/character` Effects tab and effect toggle interactions.
 *
 * @packageDocumentation
 */

import {
  CharacterFactory,
  EffectLifecycleService,
  EffectResolutionEngine,
  type ResolvedCharacterSheet,
} from "@realm/core";
import type {
  CharacterData,
  EffectDefinitionData,
  ICharacterRepository,
  IEffectDefinitionProvider,
  Snowflake,
} from "@realm/common";
import type { InteractionSessionRepository } from "@realm/repositories";
import { renderEngine, type NormalizedRenderEnvelope } from "../../../ui";
import {
  CharacterSessionStateDataSchema,
  CharacterSheetTab,
  CharacterWorkflowStep,
  type CharacterSessionStateData,
} from "../character-session.definitions";
import { CharacterEffectsRecipe } from "../character.recipes";

/**
 * Handles opening the Effects tab, resolving effective sheets, and toggling active effects.
 */
export class CharacterEffectsAction {
  private readonly sessionRepo: InteractionSessionRepository;
  private readonly characterRepo: ICharacterRepository;
  private readonly effectProvider?: IEffectDefinitionProvider;
  private readonly effectEngine = new EffectResolutionEngine();
  private readonly effectLifecycle = new EffectLifecycleService();

  /**
   * Initializes the character effects action handler.
   */
  constructor(
    sessionRepo: InteractionSessionRepository,
    characterRepo: ICharacterRepository,
    effectProvider?: IEffectDefinitionProvider
  ) {
    this.sessionRepo = sessionRepo;
    this.characterRepo = characterRepo;
    this.effectProvider = effectProvider;
  }

  /**
   * Resolves a character's active effects into a `ResolvedCharacterSheet` for display.
   */
  public async resolveCharacterSheet(
    character: CharacterData
  ): Promise<ResolvedCharacterSheet | undefined> {
    const activeEffects = character.activeEffects ?? [];
    if (activeEffects.length === 0) {
      return undefined;
    }

    const defs = new Map<string, EffectDefinitionData>();
    if (this.effectProvider) {
      const refs = activeEffects
        .filter((e) => e.definitionRef && !e.inlineDefinition)
        .map((e) => e.definitionRef!);
      if (refs.length > 0) {
        const fetched = await this.effectProvider.getManyByRefs(refs, {
          chronicleId: character.chronicleId,
          userId: character.userId,
        });
        for (const [key, def] of fetched.entries()) {
          defs.set(key, def);
        }
      }
    }

    return this.effectEngine.resolve(character, defs);
  }

  /**
   * Transitions the session to the Effects tab and renders the active effects view.
   */
  public async openEffectsTab(
    sessionId: Snowflake,
    state: CharacterSessionStateData,
    character: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const updated = await this.sessionRepo.update(
      sessionId,
      {
        step: CharacterWorkflowStep.EffectsTab,
        state: { ...state, activeTab: CharacterSheetTab.Effects },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(CharacterEffectsRecipe, {
      sessionId: updated.id,
      character,
      concept: updated.state.concept,
      ambition: updated.state.ambition,
      bannerText: updated.state.lastActionBanner,
    });
  }

  /**
   * Toggles a single active effect's `enabled` state and re-renders the Effects tab.
   */
  public async toggleEffect(
    sessionId: Snowflake,
    state: CharacterSessionStateData,
    character: CharacterData,
    effectId: Snowflake
  ): Promise<NormalizedRenderEnvelope> {
    const current = character.activeEffects ?? [];
    const target = current.find((e) => e.id === effectId);
    const nextEffects = this.effectLifecycle.toggleEffect(current, effectId);
    const entity = CharacterFactory.create(character);
    entity.setActiveEffects(nextEffects);
    const saved = await this.characterRepo.update(entity.toData());

    const banner = target
      ? `${target.enabled ? "⏸️ Disabled" : "✅ Enabled"} **${target.cachedName}**.`
      : "✨ Updated active effects.";

    const updated = await this.sessionRepo.update(
      sessionId,
      {
        step: CharacterWorkflowStep.EffectsTab,
        state: {
          ...state,
          activeTab: CharacterSheetTab.Effects,
          lastActionBanner: banner,
        },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(CharacterEffectsRecipe, {
      sessionId: updated.id,
      character: saved,
      concept: updated.state.concept,
      ambition: updated.state.ambition,
      bannerText: updated.state.lastActionBanner,
    });
  }
}
