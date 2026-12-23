/**
 * Focused helper utilities integrating `@realm/core`'s Effect Engine with
 * Discord `/roll` execution without bloating `ExecuteMainRollAction`.
 *
 * @packageDocumentation
 */

import {
  Character20th,
  Character5th,
  CharacterFactory,
  EffectLifecycleService,
  EffectResolutionEngine,
  EffectTriggerService,
  RollModifierService,
  type ResolvedCharacterSheet,
  type UnifiedRollResult,
} from "@realm/core";
import type {
  CharacterData,
  EffectDefinitionData,
  ICharacterRepository,
  IEffectDefinitionProvider,
  RollEvaluationResultData,
} from "@realm/common";
import type { RollSessionStateData } from "../roll-session.definitions";

const effectEngine = new EffectResolutionEngine();
const rollModifierService = new RollModifierService();
const effectTriggerService = new EffectTriggerService(effectEngine);
const effectLifecycleService = new EffectLifecycleService();

/**
 * Output of pre-roll character effect evaluation.
 */
export interface EvaluatedRollEffects {
  resolvedSheet?: ResolvedCharacterSheet;
  rollEval?: RollEvaluationResultData;
  traits: string[];
}

/**
 * Resolves a character's active effects and evaluates Phase 3 roll modifiers
 * honoring caller-owned per-roll `excludedEffectIds` and `includedEffectIds`.
 *
 * @param state - Active `/roll` session state
 * @param character - Optional linked character record
 * @param effectProvider - Optional injected definition provider for external refs
 * @returns Resolved sheet, evaluated roll modifiers, and normalized trait list
 */
export async function evaluateRollEffects(
  state: RollSessionStateData,
  character?: CharacterData,
  effectProvider?: IEffectDefinitionProvider
): Promise<EvaluatedRollEffects> {
  const traits =
    state.selectedTraits && state.selectedTraits.length > 0
      ? [...state.selectedTraits]
      : ([state.selectedAttribute, state.selectedSkill].filter(
          Boolean
        ) as string[]);

  if (!character || !character.activeEffects?.length) {
    return { traits };
  }

  const defs = new Map<string, EffectDefinitionData>();
  if (effectProvider) {
    const refs = character.activeEffects
      .filter((e) => e.definitionRef && !e.inlineDefinition)
      .map((e) => e.definitionRef!);
    if (refs.length > 0) {
      const fetched = await effectProvider.getManyByRefs(refs, {
        chronicleId: character.chronicleId,
        userId: character.userId,
      });
      for (const [key, def] of fetched.entries()) {
        defs.set(key, def);
      }
    }
  }

  const resolvedSheet = effectEngine.resolve(character, defs);
  const rollEval = rollModifierService.evaluate(
    resolvedSheet,
    {
      characterId: character.id,
      splat: character.splat,
      rollerType: state.rollerType,
      rollKind: "standard",
      traits,
      tags: [],
    },
    {
      excludedEffectIds: state.excludedEffectIds ?? [],
      includedEffectIds: state.includedEffectIds ?? [],
    }
  );

  return { resolvedSheet, rollEval, traits };
}

/**
 * Computes the final effective dice pool by combining any delta from modified
 * character trait ratings plus Phase 3 `rollEval.poolDelta`, clamped to `1..50`.
 *
 * @param state - Active `/roll` session state
 * @param character - Linked character record (if any)
 * @param baseCalculatedPool - Pool calculated using unmodified base traits & surges
 * @param traits - Normalized trait keys selected for the roll
 * @param resolvedSheet - Optional resolved sheet projection
 * @param rollEval - Optional Phase 3 roll modifier evaluation
 * @returns Clamped effective pool (`1..50`)
 */
export function applyEffectivePoolAdjustment(
  state: RollSessionStateData,
  character: CharacterData | undefined,
  baseCalculatedPool: number,
  traits: readonly string[],
  resolvedSheet?: ResolvedCharacterSheet,
  rollEval?: RollEvaluationResultData
): number {
  if (!rollEval) {
    return baseCalculatedPool;
  }

  let traitEffectDelta = 0;
  if (character && resolvedSheet && traits.length > 0) {
    const entity = CharacterFactory.create(character);
    if (entity instanceof Character5th) {
      const rawPool = entity.buildCustomTraitPool({
        traits,
        modifier: 0,
      }).pool;
      const effectivePool = entity.buildCustomTraitPool({
        traits,
        modifier: 0,
        resolvedSheet,
      }).pool;
      traitEffectDelta = effectivePool - rawPool;
    } else if (entity instanceof Character20th) {
      const rawPool = entity.buildTraitPool({
        attribute: state.selectedAttribute,
        skill: state.selectedSkill,
        modifier: 0,
      }).pool;
      const effectivePool = entity.buildTraitPool({
        attribute: state.selectedAttribute,
        skill: state.selectedSkill,
        modifier: 0,
        resolvedSheet,
      }).pool;
      traitEffectDelta = effectivePool - rawPool;
    }
  }

  return Math.max(
    1,
    Math.min(50, baseCalculatedPool + traitEffectDelta + rollEval.poolDelta)
  );
}

/**
 * Evaluates post-roll effect triggers, consumes matching `uses`-based effects,
 * expires self-expiring triggers, applies triggered self effects, and persists
 * the updated character record when mutations occurred.
 *
 * @returns Updated character DTO (or original) and human-readable roll card notes
 */
export async function applyPostRollEffects(params: {
  rollResult: UnifiedRollResult;
  state: RollSessionStateData;
  character: CharacterData;
  resolvedSheet: ResolvedCharacterSheet;
  rollEval: RollEvaluationResultData;
  traits: readonly string[];
  effectProvider?: IEffectDefinitionProvider;
  characterRepo: ICharacterRepository;
}): Promise<{ character: CharacterData; effectNotes: string[] }> {
  const {
    rollResult,
    state,
    character,
    resolvedSheet,
    rollEval,
    traits,
    effectProvider,
    characterRepo,
  } = params;

  const effectNotes: string[] = [];
  const plan = effectTriggerService.evaluatePostRoll(
    rollResult,
    resolvedSheet,
    {
      characterId: character.id,
      splat: character.splat,
      rollerType: state.rollerType,
      rollKind: "standard",
      traits: [...traits],
      tags: [],
    },
    new Set(rollEval.matchedSelectors)
  );

  let nextEffects = [...(character.activeEffects ?? [])];
  let mutated = false;

  if (plan.usesToDecrementIds.length > 0) {
    const consumed = effectLifecycleService.consumeRollUses(
      nextEffects,
      plan.usesToDecrementIds
    );
    nextEffects = consumed.activeEffects;
    mutated = true;
    if (consumed.expired.length > 0) {
      effectNotes.push(
        `✨ *Consumed effect(s): ${consumed.expired.map((e) => e.cachedName).join(", ")}*`
      );
    }
  }

  if (plan.toExpireIds.length > 0) {
    const expireSet = new Set(plan.toExpireIds);
    nextEffects = nextEffects.filter((e) => !expireSet.has(e.id));
    mutated = true;
  }

  if (plan.toApply.length > 0) {
    for (const planned of plan.toApply) {
      if (planned.target !== "self" && planned.target !== "both") continue;
      const def =
        planned.inlineDefinition ??
        (planned.definitionRef && effectProvider
          ? await effectProvider.getByRef(
              planned.definitionRef.source,
              planned.definitionRef.refId,
              {
                chronicleId: character.chronicleId,
                userId: character.userId,
              }
            )
          : null);
      if (!def) continue;

      const applied = effectLifecycleService.applyEffect(nextEffects, def, {
        definitionRef: planned.definitionRef,
        storeInline: Boolean(planned.inlineDefinition),
        contextValues: planned.contextValues,
      });
      nextEffects = applied.activeEffects;
      mutated = true;
      effectNotes.push(
        `✨ *Triggered effect: **${applied.instance.cachedName}***`
      );
    }
  }

  if (!mutated) {
    return { character, effectNotes };
  }

  const entity = CharacterFactory.create(character);
  entity.setActiveEffects(nextEffects);
  const saved = await characterRepo.update(entity.toData());
  return { character: saved, effectNotes };
}
