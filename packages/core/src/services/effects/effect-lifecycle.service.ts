/**
 * Pure immutable lifecycle service for active character effects.
 *
 * Handles applying & stacking effects, toggling enabled state, binding/unbinding
 * feature attachments (Merits, Flaws, Discipline Powers, Forms, Equipment),
 * PvP activation (`self` | `other` | `both`), and delegates duration/overflow
 * calculations to `effect-duration.util.ts`.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectInstanceData,
  ActiveEffectOriginData,
  ActiveEffectOverridesData,
  EffectAttachmentData,
  EffectDefinitionData,
  EffectDefinitionRefData,
  EffectDurationSpecData,
  NarrativeScope,
  Snowflake,
  TrackerOverflowEventData,
  TrackerOverflowPolicy,
} from "@realm/common";
import {
  DurationKind,
  EffectAttachmentBinding,
  EffectOriginKind,
  EffectSourceKind,
  EffectTargetScope,
  StackingPolicy,
  TrackerOverflowPolicy as OverflowPolicyEnum,
  generateSnowflake,
} from "@realm/common";
import {
  consumeRollUses as consumeRollUsesUtil,
  endNarrativeScope as endNarrativeScopeUtil,
  instantiateDuration,
  resolve5thTrackerOverflow as resolve5thTrackerOverflowUtil,
  tickCombatRound as tickCombatRoundUtil,
  tickCombatTurn as tickCombatTurnUtil,
  type EffectLifecycleTickResult,
} from "./effect-duration.util";

export type { EffectLifecycleTickResult } from "./effect-duration.util";

/**
 * Options passed when applying an effect definition to a character's activeEffects list.
 */
export interface ApplyEffectOptions {
  /** Optional explicit Snowflake ID */
  id?: Snowflake;
  /** External definition reference metadata */
  definitionRef?: EffectDefinitionRefData;
  /** Whether to embed the full definition inline (used for ad-hoc or self-contained attachments) */
  storeInline?: boolean;
  /** Duration override replacing the definition's `defaultDuration` */
  durationOverride?: EffectDurationSpecData;
  /** Origin metadata explaining what created this effect */
  origin?: Partial<ActiveEffectOriginData>;
  /** Optional runtime overrides */
  overrides?: ActiveEffectOverridesData;
  /** Frozen numeric context snapshot (e.g. `{ margin: 3 }`) */
  contextValues?: Record<string, number>;
  /** Resolver for formula-based durations (defaults to reading `contextValues`) */
  resolveValue?: (path: string) => number;
  /** Combat tracker ID binding for `rounds` durations */
  combatTrackerId?: Snowflake;
  /** Character whose turn drives `start_of_turn` / `end_of_turn` ticks */
  turnOwnerCharacterId?: Snowflake;
  /** Override initial enabled state */
  enabled?: boolean;
  /** Optional player/ST note */
  notes?: string;
  /** Timestamp override (ISO string) for deterministic tests */
  now?: string;
}

/**
 * Computes the matching stack key for an existing instance.
 */
function getInstanceStackKey(
  instance: ActiveEffectInstanceData
): string | undefined {
  return (
    instance.inlineDefinition?.stackKey ??
    instance.inlineDefinition?.slug ??
    instance.definitionRef?.refId
  );
}

/**
 * Pure service managing active effect lifecycles across sheets, rolls, and combat trackers.
 */
export class EffectLifecycleService {
  /**
   * Applies an `EffectDefinitionData` to a character's `activeEffects` list, honoring
   * the definition's `StackingPolicy`.
   */
  public applyEffect(
    instances: readonly ActiveEffectInstanceData[],
    definition: EffectDefinitionData,
    options: ApplyEffectOptions = {}
  ): {
    activeEffects: ActiveEffectInstanceData[];
    instance: ActiveEffectInstanceData;
    action: "added" | "refreshed" | "stacked" | "ignored";
  } {
    const stackKey = definition.stackKey ?? definition.slug;
    const duration = instantiateDuration(
      options.durationOverride ?? definition.defaultDuration,
      options
    );
    const now = options.now ?? new Date().toISOString();

    const existingIndex =
      definition.stacking !== StackingPolicy.Stack
        ? instances.findIndex((inst) => getInstanceStackKey(inst) === stackKey)
        : -1;

    const existing =
      existingIndex !== -1 ? instances[existingIndex] : undefined;
    if (existing) {
      if (definition.stacking === StackingPolicy.IgnoreIfPresent) {
        return {
          activeEffects: [...instances],
          instance: existing,
          action: "ignored",
        };
      }

      if (definition.stacking === StackingPolicy.IncrementStacks) {
        const nextStacks = Math.min(definition.maxStacks, existing.stacks + 1);
        const updated: ActiveEffectInstanceData = {
          ...existing,
          stacks: nextStacks,
          duration,
          contextValues: options.contextValues ?? existing.contextValues,
          appliedAt: now,
        };
        const nextList = [...instances];
        nextList[existingIndex] = updated;
        return {
          activeEffects: nextList,
          instance: updated,
          action: "stacked",
        };
      }

      const refreshed: ActiveEffectInstanceData = {
        ...existing,
        cachedName: options.overrides?.name ?? definition.name,
        enabled: options.enabled ?? existing.enabled,
        duration,
        contextValues: options.contextValues ?? existing.contextValues,
        appliedAt: now,
        notes: options.notes ?? existing.notes,
      };
      const nextList = [...instances];
      nextList[existingIndex] = refreshed;
      return {
        activeEffects: nextList,
        instance: refreshed,
        action: "refreshed",
      };
    }

    const created: ActiveEffectInstanceData = {
      id: options.id ?? generateSnowflake(),
      definitionRef: options.definitionRef,
      inlineDefinition: options.storeInline ? definition : undefined,
      overrides: options.overrides,
      cachedName: options.overrides?.name ?? definition.name,
      enabled: options.enabled ?? definition.defaultEnabled,
      stacks: 1,
      duration,
      origin: {
        kind: options.origin?.kind ?? EffectOriginKind.Manual,
        binding: options.origin?.binding,
        sourceId: options.origin?.sourceId,
        sourceInstanceId: options.origin?.sourceInstanceId,
        sourceName: options.origin?.sourceName,
        appliedByUserId: options.origin?.appliedByUserId,
      },
      contextValues: options.contextValues ?? {},
      appliedAt: now,
      notes: options.notes,
    };

    return {
      activeEffects: [...instances, created],
      instance: created,
      action: "added",
    };
  }

  /**
   * Toggles an active effect's `enabled` state.
   */
  public toggleEffect(
    instances: readonly ActiveEffectInstanceData[],
    effectId: Snowflake,
    enabled?: boolean
  ): ActiveEffectInstanceData[] {
    return instances.map((inst) =>
      inst.id === effectId
        ? { ...inst, enabled: enabled ?? !inst.enabled }
        : inst
    );
  }

  /**
   * Removes an active effect by its Snowflake instance ID.
   */
  public removeEffect(
    instances: readonly ActiveEffectInstanceData[],
    effectId: Snowflake
  ): ActiveEffectInstanceData[] {
    return instances.filter((inst) => inst.id !== effectId);
  }

  /**
   * Automatically applies all `bound` attachments belonging to a feature
   * (e.g., when adding a Merit, Flaw, Form, or Equipment item to a sheet).
   */
  public attachFeatureEffects(
    instances: readonly ActiveEffectInstanceData[],
    attachments: readonly EffectAttachmentData[],
    featureMeta: {
      originKind: ActiveEffectOriginData["kind"];
      sourceId: string;
      sourceInstanceId: string;
      sourceName: string;
      appliedByUserId?: Snowflake;
    },
    definitionsMap: ReadonlyMap<string, EffectDefinitionData> = new Map()
  ): ActiveEffectInstanceData[] {
    let current = [...instances];

    for (const attachment of attachments) {
      if (attachment.binding !== EffectAttachmentBinding.Bound) continue;
      if (
        attachment.target !== EffectTargetScope.Self &&
        attachment.target !== EffectTargetScope.Both
      ) {
        continue;
      }

      const def = this.lookupAttachmentDefinition(attachment, definitionsMap);
      if (!def) continue;

      const applied = this.applyEffect(current, def, {
        definitionRef: attachment.definitionRef,
        storeInline: Boolean(attachment.inlineDefinition),
        durationOverride: attachment.durationOverride ?? {
          kind: DurationKind.Permanent,
        },
        origin: {
          kind: featureMeta.originKind,
          binding: EffectAttachmentBinding.Bound,
          sourceId: featureMeta.sourceId,
          sourceInstanceId: featureMeta.sourceInstanceId,
          sourceName: featureMeta.sourceName,
          appliedByUserId: featureMeta.appliedByUserId,
        },
      });
      current = applied.activeEffects;
    }

    return current;
  }

  /**
   * Removes all `bound` active effects owned by a removed feature instance.
   */
  public detachFeatureEffects(
    instances: readonly ActiveEffectInstanceData[],
    sourceInstanceId: string
  ): EffectLifecycleTickResult {
    const activeEffects: ActiveEffectInstanceData[] = [];
    const expired: ActiveEffectInstanceData[] = [];

    for (const inst of instances) {
      if (
        inst.origin.binding === EffectAttachmentBinding.Bound &&
        inst.origin.sourceInstanceId === sourceInstanceId
      ) {
        expired.push(inst);
      } else {
        activeEffects.push(inst);
      }
    }

    return { activeEffects, expired };
  }

  /**
   * Activates `on_activate` attachments for a feature/power, returning updated
   * effect lists separately for `self` and an optional PvP `target`.
   */
  public activateFeatureEffects(
    selfEffects: readonly ActiveEffectInstanceData[],
    targetEffects: readonly ActiveEffectInstanceData[] | undefined,
    attachments: readonly EffectAttachmentData[],
    featureMeta: {
      originKind: ActiveEffectOriginData["kind"];
      sourceId: string;
      sourceInstanceId?: string;
      sourceName: string;
      appliedByUserId?: Snowflake;
      contextValues?: Record<string, number>;
      combatTrackerId?: Snowflake;
      turnOwnerCharacterId?: Snowflake;
    },
    definitionsMap: ReadonlyMap<string, EffectDefinitionData> = new Map()
  ): {
    selfEffects: ActiveEffectInstanceData[];
    targetEffects?: ActiveEffectInstanceData[];
    appliedToSelf: ActiveEffectInstanceData[];
    appliedToTarget: ActiveEffectInstanceData[];
  } {
    let nextSelf = [...selfEffects];
    let nextTarget = targetEffects ? [...targetEffects] : undefined;
    const appliedToSelf: ActiveEffectInstanceData[] = [];
    const appliedToTarget: ActiveEffectInstanceData[] = [];

    for (const attachment of attachments) {
      if (attachment.binding !== EffectAttachmentBinding.OnActivate) continue;
      const def = this.lookupAttachmentDefinition(attachment, definitionsMap);
      if (!def) continue;

      const baseOptions: ApplyEffectOptions = {
        definitionRef: attachment.definitionRef,
        storeInline: Boolean(attachment.inlineDefinition),
        durationOverride: attachment.durationOverride,
        contextValues: featureMeta.contextValues,
        combatTrackerId: featureMeta.combatTrackerId,
        turnOwnerCharacterId: featureMeta.turnOwnerCharacterId,
        origin: {
          kind: featureMeta.originKind,
          binding: EffectAttachmentBinding.OnActivate,
          sourceId: featureMeta.sourceId,
          sourceInstanceId: featureMeta.sourceInstanceId,
          sourceName: featureMeta.sourceName,
          appliedByUserId: featureMeta.appliedByUserId,
        },
      };

      if (
        attachment.target === EffectTargetScope.Self ||
        attachment.target === EffectTargetScope.Both
      ) {
        const res = this.applyEffect(nextSelf, def, baseOptions);
        nextSelf = res.activeEffects;
        if (res.action !== "ignored") appliedToSelf.push(res.instance);
      }

      if (
        nextTarget &&
        (attachment.target === EffectTargetScope.Other ||
          attachment.target === EffectTargetScope.Both)
      ) {
        const res = this.applyEffect(nextTarget, def, baseOptions);
        nextTarget = res.activeEffects;
        if (res.action !== "ignored") appliedToTarget.push(res.instance);
      }
    }

    return {
      selfEffects: nextSelf,
      targetEffects: nextTarget,
      appliedToSelf,
      appliedToTarget,
    };
  }

  /**
   * Decrements `rounds` effects matching a character's turn boundary.
   */
  public tickCombatTurn(
    instances: readonly ActiveEffectInstanceData[],
    params: {
      combatTrackerId?: Snowflake;
      activeCharacterId: Snowflake;
      timing: "start_of_turn" | "end_of_turn";
    }
  ): EffectLifecycleTickResult {
    return tickCombatTurnUtil(instances, params);
  }

  /**
   * Decrements `end_of_round` effects when a combat round advances.
   */
  public tickCombatRound(
    instances: readonly ActiveEffectInstanceData[],
    params: { combatTrackerId?: Snowflake } = {}
  ): EffectLifecycleTickResult {
    return tickCombatRoundUtil(instances, params);
  }

  /**
   * Expires narrative-scoped effects using hierarchy cascade (`story` > `session` > `night` > `scene`).
   */
  public endNarrativeScope(
    instances: readonly ActiveEffectInstanceData[],
    scope: NarrativeScope
  ): EffectLifecycleTickResult {
    return endNarrativeScopeUtil(instances, scope);
  }

  /**
   * Decrements specific `uses`-based effects after a roll executes, expiring those hitting `0`.
   */
  public consumeRollUses(
    instances: readonly ActiveEffectInstanceData[],
    effectIdsToDecrement: readonly Snowflake[]
  ): EffectLifecycleTickResult {
    return consumeRollUsesUtil(instances, effectIdsToDecrement);
  }

  /**
   * Applies an explicit `TrackerOverflowPolicy` when a tracker's effective maximum
   * decreases below its current recorded damage.
   */
  public resolve5thTrackerOverflow(
    trackerName: string,
    state: { superficial: number; aggravated: number },
    previousMax: number,
    newEffectiveMax: number,
    policy: TrackerOverflowPolicy = OverflowPolicyEnum.Keep
  ): {
    superficial: number;
    aggravated: number;
    overflowEvent?: TrackerOverflowEventData;
  } {
    return resolve5thTrackerOverflowUtil(
      trackerName,
      state,
      previousMax,
      newEffectiveMax,
      policy
    );
  }

  private lookupAttachmentDefinition(
    attachment: EffectAttachmentData,
    definitionsMap: ReadonlyMap<string, EffectDefinitionData>
  ): EffectDefinitionData | undefined {
    if (attachment.inlineDefinition) {
      return attachment.inlineDefinition;
    }
    if (attachment.definitionRef) {
      const ref = attachment.definitionRef;
      return (
        definitionsMap.get(`${ref.source}:${ref.refId}`) ??
        definitionsMap.get(ref.refId) ??
        definitionsMap.get(`${EffectSourceKind.Content}:${ref.refId}`)
      );
    }
    return undefined;
  }
}
