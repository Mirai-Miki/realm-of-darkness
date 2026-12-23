/**
 * Pure duration instantiation, combat turn/round ticking, narrative expiry
 * cascades, roll-use consumption, and 5th Edition tracker overflow helpers.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectDurationStateData,
  ActiveEffectInstanceData,
  EffectDurationSpecData,
  NarrativeScope,
  Snowflake,
  TrackerOverflowEventData,
  TrackerOverflowPolicy,
} from "@realm/common";
import {
  CombatTickTiming,
  DurationKind,
  NarrativeScope as NarrativeScopeEnum,
  TrackerOverflowPolicy as OverflowPolicyEnum,
} from "@realm/common";
import { evaluateEffectExpression } from "./effect-expression.util";

const NARRATIVE_SCOPE_RANK: Record<NarrativeScope, number> = {
  [NarrativeScopeEnum.Scene]: 1,
  [NarrativeScopeEnum.Night]: 2,
  [NarrativeScopeEnum.Session]: 3,
  [NarrativeScopeEnum.Story]: 4,
};

/**
 * Context options used when instantiating a duration template into runtime state.
 */
export interface DurationInstantiationOptions {
  /** Frozen numeric context snapshot (e.g. `{ margin: 3 }`) */
  contextValues?: Record<string, number>;
  /** Custom resolver for formula-based durations */
  resolveValue?: (path: string) => number;
  /** Combat tracker ID binding for `rounds` durations */
  combatTrackerId?: Snowflake;
  /** Character whose turn drives `start_of_turn` / `end_of_turn` ticks */
  turnOwnerCharacterId?: Snowflake;
}

/**
 * Result returned by lifecycle tick and expiry helpers.
 */
export interface EffectLifecycleTickResult {
  /** Updated remaining active effect instances */
  activeEffects: ActiveEffectInstanceData[];
  /** Instances that expired and were removed */
  expired: ActiveEffectInstanceData[];
}

/**
 * Resolves a duration template specification into a concrete runtime duration state.
 *
 * @param spec - Duration template from an effect definition or attachment override
 * @param options - Context values, resolvers, and combat tracking identifiers
 * @returns Concrete `ActiveEffectDurationStateData`
 */
export function instantiateDuration(
  spec: EffectDurationSpecData,
  options: DurationInstantiationOptions
): ActiveEffectDurationStateData {
  const resolvePath =
    options.resolveValue ??
    ((path: string) => {
      if (path.startsWith("trigger.")) {
        return options.contextValues?.[path.slice("trigger.".length)] ?? 0;
      }
      return 0;
    });

  switch (spec.kind) {
    case DurationKind.Permanent:
      return { kind: DurationKind.Permanent };
    case DurationKind.Manual:
      return { kind: DurationKind.Manual };
    case DurationKind.Narrative:
      return { kind: DurationKind.Narrative, scope: spec.scope };
    case DurationKind.Until:
      return { kind: DurationKind.Until, expiresAt: spec.expiresAt };
    case DurationKind.Rounds: {
      const evaluated = evaluateEffectExpression(
        spec.rounds,
        resolvePath
      ).value;
      const rounds = Math.max(1, Math.round(evaluated));
      return {
        kind: DurationKind.Rounds,
        totalRounds: rounds,
        remainingRounds: rounds,
        tickTiming: spec.tickTiming,
        combatTrackerId: options.combatTrackerId,
        turnOwnerCharacterId: options.turnOwnerCharacterId,
      };
    }
    case DurationKind.Uses: {
      const evaluated = evaluateEffectExpression(spec.uses, resolvePath).value;
      const uses = Math.max(1, Math.round(evaluated));
      return {
        kind: DurationKind.Uses,
        totalUses: uses,
        remainingUses: uses,
        consumeOnSelectors: [...spec.consumeOnSelectors],
      };
    }
  }
}

/**
 * Decrements `rounds` effects matching a character's turn boundary (`start_of_turn` or `end_of_turn`).
 *
 * @param instances - Current active effect instances
 * @param params - Combat tracker ID, active character ID, and timing boundary
 * @returns Remaining and expired effect partitions
 */
export function tickCombatTurn(
  instances: readonly ActiveEffectInstanceData[],
  params: {
    combatTrackerId?: Snowflake;
    activeCharacterId: Snowflake;
    timing: "start_of_turn" | "end_of_turn";
  }
): EffectLifecycleTickResult {
  const activeEffects: ActiveEffectInstanceData[] = [];
  const expired: ActiveEffectInstanceData[] = [];

  for (const inst of instances) {
    if (
      inst.duration.kind !== DurationKind.Rounds ||
      inst.duration.tickTiming !== params.timing
    ) {
      activeEffects.push(inst);
      continue;
    }
    if (
      params.combatTrackerId &&
      inst.duration.combatTrackerId &&
      inst.duration.combatTrackerId !== params.combatTrackerId
    ) {
      activeEffects.push(inst);
      continue;
    }
    if (
      inst.duration.turnOwnerCharacterId &&
      inst.duration.turnOwnerCharacterId !== params.activeCharacterId
    ) {
      activeEffects.push(inst);
      continue;
    }

    const remaining = inst.duration.remainingRounds - 1;
    if (remaining <= 0) {
      expired.push({
        ...inst,
        duration: { ...inst.duration, remainingRounds: 0 },
      });
    } else {
      activeEffects.push({
        ...inst,
        duration: { ...inst.duration, remainingRounds: remaining },
      });
    }
  }

  return { activeEffects, expired };
}

/**
 * Decrements `end_of_round` effects when a combat round advances.
 *
 * @param instances - Current active effect instances
 * @param params - Optional combat tracker scope
 * @returns Remaining and expired effect partitions
 */
export function tickCombatRound(
  instances: readonly ActiveEffectInstanceData[],
  params: { combatTrackerId?: Snowflake } = {}
): EffectLifecycleTickResult {
  const activeEffects: ActiveEffectInstanceData[] = [];
  const expired: ActiveEffectInstanceData[] = [];

  for (const inst of instances) {
    if (
      inst.duration.kind !== DurationKind.Rounds ||
      inst.duration.tickTiming !== CombatTickTiming.EndOfRound
    ) {
      activeEffects.push(inst);
      continue;
    }
    if (
      params.combatTrackerId &&
      inst.duration.combatTrackerId &&
      inst.duration.combatTrackerId !== params.combatTrackerId
    ) {
      activeEffects.push(inst);
      continue;
    }

    const remaining = inst.duration.remainingRounds - 1;
    if (remaining <= 0) {
      expired.push({
        ...inst,
        duration: { ...inst.duration, remainingRounds: 0 },
      });
    } else {
      activeEffects.push({
        ...inst,
        duration: { ...inst.duration, remainingRounds: remaining },
      });
    }
  }

  return { activeEffects, expired };
}

/**
 * Expires narrative-scoped effects using hierarchy cascade (`story` > `session` > `night` > `scene`).
 *
 * @param instances - Current active effect instances
 * @param scope - Ending narrative timeframe
 * @returns Remaining and expired effect partitions
 */
export function endNarrativeScope(
  instances: readonly ActiveEffectInstanceData[],
  scope: NarrativeScope
): EffectLifecycleTickResult {
  const targetRank = NARRATIVE_SCOPE_RANK[scope];
  const activeEffects: ActiveEffectInstanceData[] = [];
  const expired: ActiveEffectInstanceData[] = [];

  for (const inst of instances) {
    if (
      inst.duration.kind === DurationKind.Narrative &&
      NARRATIVE_SCOPE_RANK[inst.duration.scope] <= targetRank
    ) {
      expired.push(inst);
    } else {
      activeEffects.push(inst);
    }
  }

  return { activeEffects, expired };
}

/**
 * Decrements specific `uses`-based effects after a roll executes, expiring those hitting `0`.
 *
 * @param instances - Current active effect instances
 * @param effectIdsToDecrement - IDs of `uses` instances consumed by the executed roll
 * @returns Remaining and expired effect partitions
 */
export function consumeRollUses(
  instances: readonly ActiveEffectInstanceData[],
  effectIdsToDecrement: readonly Snowflake[]
): EffectLifecycleTickResult {
  const targetSet = new Set(effectIdsToDecrement);
  const activeEffects: ActiveEffectInstanceData[] = [];
  const expired: ActiveEffectInstanceData[] = [];

  for (const inst of instances) {
    if (inst.duration.kind !== DurationKind.Uses || !targetSet.has(inst.id)) {
      activeEffects.push(inst);
      continue;
    }

    const remaining = inst.duration.remainingUses - 1;
    if (remaining <= 0) {
      expired.push({
        ...inst,
        duration: { ...inst.duration, remainingUses: 0 },
      });
    } else {
      activeEffects.push({
        ...inst,
        duration: { ...inst.duration, remainingUses: remaining },
      });
    }
  }

  return { activeEffects, expired };
}

/**
 * Applies an explicit `TrackerOverflowPolicy` when a 5th Edition tracker's effective maximum
 * drops below its current recorded damage.
 *
 * @param trackerName - Canonical tracker name (e.g. `"health"`, `"willpower"`)
 * @param state - Current superficial and aggravated damage counts
 * @param previousMax - Effective max before reduction
 * @param newEffectiveMax - Effective max after reduction
 * @param policy - Overflow resolution policy
 * @returns Adjusted damage values plus an optional `TrackerOverflowEventData`
 */
export function resolve5thTrackerOverflow(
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
  const totalDamage = state.superficial + state.aggravated;
  const overflowAmount = Math.max(0, totalDamage - newEffectiveMax);

  if (overflowAmount === 0) {
    return {
      superficial: state.superficial,
      aggravated: state.aggravated,
    };
  }

  if (policy === OverflowPolicyEnum.Keep) {
    return {
      superficial: state.superficial,
      aggravated: state.aggravated,
      overflowEvent: {
        tracker: trackerName,
        policy,
        previousMax,
        newMax: newEffectiveMax,
        overflowAmount,
        convertedToAggravated: 0,
        clampedAmount: 0,
      },
    };
  }

  if (policy === OverflowPolicyEnum.Clamp) {
    const removeFromSup = Math.min(state.superficial, overflowAmount);
    const remainingOverflow = overflowAmount - removeFromSup;
    const removeFromAgg = Math.min(state.aggravated, remainingOverflow);
    return {
      superficial: state.superficial - removeFromSup,
      aggravated: state.aggravated - removeFromAgg,
      overflowEvent: {
        tracker: trackerName,
        policy,
        previousMax,
        newMax: newEffectiveMax,
        overflowAmount,
        convertedToAggravated: 0,
        clampedAmount: removeFromSup + removeFromAgg,
      },
    };
  }

  // ConvertToAggravated converts overflowing superficial boxes into aggravated up to newEffectiveMax.
  const converted = Math.min(state.superficial, overflowAmount);
  const nextAgg = Math.min(newEffectiveMax, state.aggravated + converted);
  const nextSup = Math.max(0, newEffectiveMax - nextAgg);

  return {
    superficial: nextSup,
    aggravated: nextAgg,
    overflowEvent: {
      tracker: trackerName,
      policy,
      previousMax,
      newMax: newEffectiveMax,
      overflowAmount,
      convertedToAggravated: converted,
      clampedAmount: Math.max(0, totalDamage - (nextSup + nextAgg)),
    },
  };
}
