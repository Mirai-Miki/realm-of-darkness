/**
 * Reference example demonstrating end-to-end usage of the Effect System in
 * application code (`@realm/core` + injected `IEffectDefinitionProvider`).
 *
 * Strictly typed with zero `any`.
 */

import {
  ApplicationMode,
  CombatTickTiming,
  DiceRollerType,
  DurationKind,
  EffectAttachmentBinding,
  EffectCategory,
  EffectOriginKind,
  EffectTargetScope,
  SheetModifierOp,
  Splat,
  StackingPolicy,
  TrackerOverflowPolicy,
  TriggerEventType,
  type CharacterData,
  type EffectAttachmentData,
  type EffectDefinitionData,
  type IEffectDefinitionProvider,
} from "@realm/common";
import {
  EffectLifecycleService,
  EffectResolutionEngine,
  EffectTriggerService,
  RollModifierService,
  UnifiedRollService,
} from "@realm/core";

const engine = new EffectResolutionEngine();
const rollModifiers = new RollModifierService();
const triggers = new EffectTriggerService(engine);
const lifecycle = new EffectLifecycleService();

/**
 * Example 1: Attach & detach a `bound` Merit effect (automatic lifecycle with the Merit).
 */
export function exampleBoundMeritLifecycle(
  character: CharacterData,
  meritInstanceId: string,
  meritEffectDef: EffectDefinitionData
): CharacterData {
  const attachments: EffectAttachmentData[] = [
    {
      binding: EffectAttachmentBinding.Bound,
      target: EffectTargetScope.Self,
      inlineDefinition: meritEffectDef,
    },
  ];

  // When Merit is added:
  const attached = lifecycle.attachFeatureEffects(
    character.activeEffects ?? [],
    attachments,
    {
      originKind: EffectOriginKind.Merit,
      sourceId: meritEffectDef.slug,
      sourceInstanceId: meritInstanceId,
      sourceName: meritEffectDef.name,
    }
  );

  // When Merit is removed later:
  const detached = lifecycle.detachFeatureEffects(attached, meritInstanceId);

  return {
    ...character,
    activeEffects: detached.activeEffects,
  };
}

/**
 * Example 2: Activate a Power affecting `self` (+2 Strength) and a PvP `other` target (-2 Physical, 3 rounds).
 */
export function exampleActivatePvpPower(
  caster: CharacterData,
  target: CharacterData,
  combatTrackerId: string,
  margin: number
): { casterEffects: CharacterData["activeEffects"]; targetEffects: CharacterData["activeEffects"] } {
  const powerAttachments: EffectAttachmentData[] = [
    {
      binding: EffectAttachmentBinding.OnActivate,
      target: EffectTargetScope.Self,
      inlineDefinition: {
        slug: "example:power:self-might",
        name: "Surge of Might",
        description: "+2 Strength for the scene.",
        category: EffectCategory.Power,
        defaultDuration: { kind: DurationKind.Manual },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: true,
        defaultEnabled: true,
        tags: [],
        modifiers: [
          {
            kind: "sheet",
            target: "attribute.strength",
            op: SheetModifierOp.Add,
            value: 2,
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      },
    },
    {
      binding: EffectAttachmentBinding.OnActivate,
      target: EffectTargetScope.Other,
      inlineDefinition: {
        slug: "example:power:entangle",
        name: "Entangled",
        description: "-2 dice on Physical rolls.",
        category: EffectCategory.Debuff,
        defaultDuration: {
          kind: DurationKind.Rounds,
          rounds: "@trigger.margin",
          tickTiming: CombatTickTiming.EndOfTurn,
        },
        stacking: StackingPolicy.Refresh,
        maxStacks: 1,
        toggleable: false,
        defaultEnabled: true,
        tags: ["condition"],
        modifiers: [
          {
            kind: "roll",
            selectors: ["category:physical"],
            target: "pool",
            op: "add",
            value: -2,
            applicationMode: ApplicationMode.Auto,
            priority: 20,
            predicate: [],
            tags: [],
          },
        ],
        triggers: [],
      },
    },
  ];

  const activated = lifecycle.activateFeatureEffects(
    caster.activeEffects ?? [],
    target.activeEffects ?? [],
    powerAttachments,
    {
      originKind: EffectOriginKind.Power,
      sourceId: "example:power:blood-grasp",
      sourceName: "Blood Grasp",
      contextValues: { margin },
      combatTrackerId,
      turnOwnerCharacterId: target.id,
    }
  );

  return {
    casterEffects: activated.selfEffects,
    targetEffects: activated.targetEffects,
  };
}

/**
 * Example 3: Full roll pipeline (resolve -> roll evaluate with overrides -> roll -> trigger/consume).
 */
export async function exampleRollWithEffects(
  character: CharacterData,
  provider: IEffectDefinitionProvider,
  excludedEffectIds: string[],
  includedEffectIds: string[]
) {
  const active = character.activeEffects ?? [];
  const refs = active
    .filter((e) => e.definitionRef && !e.inlineDefinition)
    .map((e) => e.definitionRef!);

  const defs = await provider.getManyByRefs(refs, {
    chronicleId: character.chronicleId,
    userId: character.userId,
  });

  // Phase 1 & 2: non-destructive sheet projection
  const resolvedSheet = engine.resolve(character, defs);

  const rollContext = {
    characterId: character.id,
    splat: character.splat,
    rollerType:
      character.splat === Splat.Vampire5th
        ? DiceRollerType.V5
        : DiceRollerType.Wod20,
    rollKind: "standard",
    traits: ["strength", "brawl"],
    tags: [],
  };

  // Phase 3: roll modifier evaluation with caller-owned per-roll overrides
  const rollEval = rollModifiers.evaluate(resolvedSheet, rollContext, {
    excludedEffectIds,
    includedEffectIds,
  });

  const rollResult = new UnifiedRollService().roll({
    rollerType: rollContext.rollerType,
    effectivePool: Math.max(1, 4 + rollEval.poolDelta),
    secondaryDice: 1,
    difficulty: Math.max(1, 1 + rollEval.difficultyDelta),
  });

  // Post-roll: consume `uses` and evaluate triggers
  const plan = triggers.evaluatePostRoll(
    rollResult,
    resolvedSheet,
    rollContext,
    new Set(rollEval.matchedSelectors)
  );
  const afterConsume = lifecycle.consumeRollUses(
    active,
    plan.usesToDecrementIds
  );

  // Example overflow handling when a Health-buffing effect ends
  const overflow = lifecycle.resolve5thTrackerOverflow(
    "health",
    { superficial: 5, aggravated: 3 },
    10,
    6,
    TrackerOverflowPolicy.Keep
  );
  if (overflow.overflowEvent) {
    const overflowPlan = triggers.evaluateTrackerOverflow(
      overflow.overflowEvent,
      resolvedSheet
    );
    // Apply overflowPlan.toApply if any trigger listens to TriggerEventType.TrackerOverflow
    void overflowPlan;
    void TriggerEventType.TrackerOverflow;
  }

  return {
    resolvedSheet,
    rollEval,
    rollResult,
    nextActiveEffects: afterConsume.activeEffects,
    expiredEffects: afterConsume.expired,
  };
}
