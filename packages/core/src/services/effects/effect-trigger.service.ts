/**
 * Post-roll and event trigger evaluation engine.
 *
 * Produces an immutable `EffectMutationPlan` describing effects to apply,
 * effects to expire, and `uses`-based effects to decrement without performing I/O.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectInstanceData,
  EffectAttachmentData,
  EffectDefinitionData,
  EffectSourceKind,
  EffectTargetScope,
  EffectTriggerData,
  RollContextData,
  TrackerOverflowEventData,
} from "@realm/common";
import {
  DurationKind,
  EffectAttachmentBinding,
  TriggerEventType,
} from "@realm/common";
import type { UnifiedRollResult } from "../dice/unified-roll.service";
import { evaluatePredicates } from "./effect-predicate.util";
import {
  EffectResolutionEngine,
  type ResolvedCharacterSheet,
} from "./effect-resolution.service";

/**
 * Planned application of an effect triggered by a roll or tracker overflow.
 */
export interface PlannedEffectApplication {
  /** External definition reference (when referencing static content or custom DB) */
  definitionRef?: { source: EffectSourceKind; refId: string };
  /** Inline definition (when originating from an attachment carrying its own definition) */
  inlineDefinition?: EffectDefinitionData;
  /** Who should receive the triggered effect */
  target: EffectTargetScope;
  /** Frozen numeric context snapshot (e.g. `{ margin: 3, successes: 5 }`) */
  contextValues: Record<string, number>;
  /** Trigger event name explaining why this plan was produced */
  triggeredBy: TriggerEventType;
}

/**
 * Immutable mutation plan produced by `EffectTriggerService`.
 */
export interface EffectMutationPlan {
  toApply: PlannedEffectApplication[];
  toExpireIds: string[];
  usesToDecrementIds: string[];
}

/**
 * Maps a `UnifiedRollResult.resultType` string to all matching `TriggerEventType` values.
 */
function classifyRollEvents(
  rollResult: UnifiedRollResult
): Set<TriggerEventType> {
  const events = new Set<TriggerEventType>([TriggerEventType.RollAny]);
  const rt = rollResult.resultType.toLowerCase();

  if (rt === "critical" || rt === "rage_critical") {
    events.add(TriggerEventType.RollCritical);
    events.add(TriggerEventType.RollSuccess);
  } else if (rt === "messycritical" || rt === "messy_critical") {
    events.add(TriggerEventType.RollMessyCritical);
    events.add(TriggerEventType.RollCritical);
    events.add(TriggerEventType.RollSuccess);
  } else if (rt === "bestialfailure" || rt === "bestial_failure") {
    events.add(TriggerEventType.RollBestialFailure);
    events.add(TriggerEventType.RollFailure);
  } else if (rt === "botch" || rt === "dramaticfailure") {
    events.add(TriggerEventType.RollBotch);
    events.add(TriggerEventType.RollFailure);
  } else if (rt.includes("failure")) {
    events.add(TriggerEventType.RollFailure);
  } else if (rt.includes("success") || rollResult.margin >= 0) {
    events.add(TriggerEventType.RollSuccess);
  }

  return events;
}

/**
 * Checks whether a `uses`-based effect instance should decrement on a roll matching `selectors`.
 */
function shouldConsumeUse(
  instance: ActiveEffectInstanceData,
  matchedSelectors: ReadonlySet<string>
): boolean {
  if (!instance.enabled || instance.duration.kind !== DurationKind.Uses) {
    return false;
  }
  return instance.duration.consumeOnSelectors.some((sel) =>
    matchedSelectors.has(sel)
  );
}

/**
 * Evaluates triggers from active effects, feature attachments, and tracker overflows.
 */
export class EffectTriggerService {
  private readonly resolutionEngine: EffectResolutionEngine;

  constructor(resolutionEngine?: EffectResolutionEngine) {
    this.resolutionEngine = resolutionEngine ?? new EffectResolutionEngine();
  }

  /**
   * Evaluates all post-roll triggers and roll-use consumptions for a completed dice roll.
   *
   * @param rollResult - Outcome from `UnifiedRollService`
   * @param resolvedSheet - Character's resolved sheet snapshot used during the roll
   * @param rollContext - Context describing the roll
   * @param matchedSelectors - Selectors matched during Phase 3 roll evaluation
   * @param pendingAttachments - Optional feature `on_trigger` attachments evaluated for this roll
   * @returns Immutable `EffectMutationPlan`
   */
  public evaluatePostRoll(
    rollResult: UnifiedRollResult,
    resolvedSheet: ResolvedCharacterSheet,
    rollContext: RollContextData,
    matchedSelectors: ReadonlySet<string>,
    pendingAttachments: readonly EffectAttachmentData[] = []
  ): EffectMutationPlan {
    const events = classifyRollEvents(rollResult);
    const contextValues: Record<string, number> = {
      margin: rollResult.margin,
      successes: rollResult.successes,
    };

    const tags = new Set<string>(resolvedSheet.effectiveTags);
    for (const tag of rollContext.tags) tags.add(tag);

    const resolveValue = (path: string): number => {
      if (path.startsWith("trigger.")) {
        return contextValues[path.slice("trigger.".length)] ?? 0;
      }
      return this.resolutionEngine.getEffectiveStatValue(resolvedSheet, path);
    };

    const toApply: PlannedEffectApplication[] = [];
    const toExpireIds: string[] = [];
    const usesToDecrementIds: string[] = [];

    for (const effect of resolvedSheet.resolvedEffects) {
      if (shouldConsumeUse(effect.instance, matchedSelectors)) {
        usesToDecrementIds.push(effect.instance.id);
      }

      for (const trigger of effect.definition.triggers) {
        this.processTrigger(
          trigger,
          effect.instance.id,
          events,
          rollResult.margin,
          tags,
          resolveValue,
          contextValues,
          toApply,
          toExpireIds
        );
      }
    }

    for (const attachment of pendingAttachments) {
      if (
        attachment.binding !== EffectAttachmentBinding.OnTrigger ||
        !attachment.trigger
      ) {
        continue;
      }
      if (!events.has(attachment.trigger.event)) continue;
      if (
        attachment.trigger.minMargin !== undefined &&
        rollResult.margin < attachment.trigger.minMargin
      ) {
        continue;
      }
      const ok = evaluatePredicates(attachment.trigger.predicate, {
        tags,
        resolveValue,
      });
      if (!ok) continue;

      toApply.push({
        definitionRef: attachment.definitionRef,
        inlineDefinition: attachment.inlineDefinition,
        target: attachment.target,
        contextValues,
        triggeredBy: attachment.trigger.event,
      });
    }

    return { toApply, toExpireIds, usesToDecrementIds };
  }

  /**
   * Evaluates triggers responding to a `TrackerOverflowEventData` (e.g. Health overflow).
   */
  public evaluateTrackerOverflow(
    overflowEvent: TrackerOverflowEventData,
    resolvedSheet: ResolvedCharacterSheet
  ): EffectMutationPlan {
    const events = new Set<TriggerEventType>([
      TriggerEventType.TrackerOverflow,
    ]);
    const contextValues: Record<string, number> = {
      overflowAmount: overflowEvent.overflowAmount,
      previousMax: overflowEvent.previousMax,
      newMax: overflowEvent.newMax,
      convertedToAggravated: overflowEvent.convertedToAggravated,
    };

    const tags = new Set<string>([
      ...resolvedSheet.effectiveTags,
      `overflow:${overflowEvent.tracker}`,
    ]);

    const toApply: PlannedEffectApplication[] = [];
    const toExpireIds: string[] = [];

    for (const effect of resolvedSheet.resolvedEffects) {
      for (const trigger of effect.definition.triggers) {
        this.processTrigger(
          trigger,
          effect.instance.id,
          events,
          overflowEvent.overflowAmount,
          tags,
          (path) =>
            path.startsWith("trigger.")
              ? (contextValues[path.slice("trigger.".length)] ?? 0)
              : this.resolutionEngine.getEffectiveStatValue(
                  resolvedSheet,
                  path
                ),
          contextValues,
          toApply,
          toExpireIds
        );
      }
    }

    return { toApply, toExpireIds, usesToDecrementIds: [] };
  }

  private processTrigger(
    trigger: EffectTriggerData,
    ownerEffectId: string,
    events: ReadonlySet<TriggerEventType>,
    margin: number,
    tags: ReadonlySet<string>,
    resolveValue: (path: string) => number,
    contextValues: Record<string, number>,
    toApply: PlannedEffectApplication[],
    toExpireIds: string[]
  ): void {
    if (!events.has(trigger.event)) return;
    if (trigger.minMargin !== undefined && margin < trigger.minMargin) return;
    const passes = evaluatePredicates(trigger.predicate, {
      tags,
      resolveValue,
    });
    if (!passes) return;

    if (trigger.action.type === "expire_self") {
      toExpireIds.push(ownerEffectId);
    } else if (trigger.action.type === "apply_effect") {
      toApply.push({
        definitionRef: {
          source: trigger.action.sourceKind,
          refId: trigger.action.effectRefId,
        },
        target: trigger.action.target,
        contextValues,
        triggeredBy: trigger.event,
      });
    }
  }
}
