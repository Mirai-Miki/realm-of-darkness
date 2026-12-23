/**
 * Pure bucket-sorting, stackGroup resolution, clamping, and suppression utilities
 * used by `EffectResolutionEngine`.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectInstanceData,
  CharacterData,
  EffectDefinitionData,
  EffectDiagnosticData,
  EffectiveContributionData,
  EffectiveNumericValueData,
  EffectModifierData,
  EvaluationPhase,
  SheetModifierData,
  SheetModifierOp,
} from "@realm/common";
import {
  EffectDiagnosticCode,
  EvaluationPhase as EvaluationPhaseEnum,
  SheetModifierOp as SheetModifierOpEnum,
} from "@realm/common";
import type { CharacterPathAdapter } from "./character-path-adapter.service";
import { evaluateEffectExpression } from "./effect-expression.util";
import { evaluatePredicates } from "./effect-predicate.util";

/**
 * Default deterministic operation execution order inside a priority tier.
 */
export const DEFAULT_OP_ORDER: Record<SheetModifierOp, number> = {
  [SheetModifierOpEnum.Add]: 10,
  [SheetModifierOpEnum.Multiply]: 20,
  [SheetModifierOpEnum.Upgrade]: 30,
  [SheetModifierOpEnum.Downgrade]: 40,
  [SheetModifierOpEnum.Override]: 50,
};

/**
 * Hydrated effect pairing an `ActiveEffectInstanceData` with its resolved definition.
 */
export interface HydratedEffect {
  instance: ActiveEffectInstanceData;
  definition: EffectDefinitionData;
  effectiveName: string;
  modifiers: readonly EffectModifierData[];
}

/**
 * Internal pending sheet modifier entry grouped by expanded canonical target path.
 */
export interface PendingSheetModifier {
  effect: HydratedEffect;
  modifier: SheetModifierData;
  targetPath: string;
  priority: number;
  opOrder: number;
  appliedAt: string;
  effectId: string;
}

/**
 * Determines whether a target path belongs to Phase 2 (`derived_stats`).
 *
 * @param path - Canonical target path
 * @param explicit - Optional explicit phase override from the modifier
 * @returns True if the modifier evaluates in Phase 2
 */
export function isDerivedPhaseTarget(
  path: string,
  explicit?: EvaluationPhase
): boolean {
  if (explicit === EvaluationPhaseEnum.BaseTraits) return false;
  if (explicit === EvaluationPhaseEnum.DerivedStats) return true;
  return (
    path.startsWith("derived.") ||
    (path.startsWith("tracker.") && path.endsWith(".max"))
  );
}

/**
 * Applies a single `SheetModifierOp` mathematically to the running numeric value.
 *
 * @param current - Current running value
 * @param op - Sheet modifier operation
 * @param value - Evaluated operand value
 * @returns Updated numeric value
 */
export function applySheetOp(
  current: number,
  op: SheetModifierOp,
  value: number
): number {
  switch (op) {
    case SheetModifierOpEnum.Add:
      return current + value;
    case SheetModifierOpEnum.Multiply:
      return current * value;
    case SheetModifierOpEnum.Upgrade:
      return Math.max(current, value);
    case SheetModifierOpEnum.Downgrade:
      return Math.min(current, value);
    case SheetModifierOpEnum.Override:
      return value;
  }
}

/**
 * Checks whether a modifier is suppressed by any active `suppress` target tag or slug.
 *
 * @param modifier - Modifier metadata containing optional slug and tags
 * @param suppressedTargets - Active suppressed tag/slug set
 * @returns True if suppressed
 */
export function isModifierSuppressed(
  modifier: { slug?: string; tags?: readonly string[] },
  suppressedTargets: ReadonlySet<string>
): boolean {
  if (suppressedTargets.size === 0) return false;
  if (modifier.slug && suppressedTargets.has(modifier.slug)) {
    return true;
  }
  if (modifier.tags) {
    return modifier.tags.some((tag) => suppressedTargets.has(tag));
  }
  return false;
}

/**
 * Evaluates all pending sheet modifiers for a single canonical target path bucket.
 * Handles deterministic sorting, predicate gating, expression evaluation, suppression,
 * `stackGroup` rules (highest positive + lowest negative), clamping, and audit tracing.
 */
export function resolveSheetTargetBucket(params: {
  targetPath: string;
  bucket: PendingSheetModifier[];
  character: CharacterData;
  pathAdapter: CharacterPathAdapter;
  effectiveTags: ReadonlySet<string>;
  suppressedTargets: ReadonlySet<string>;
  diagnostics: EffectDiagnosticData[];
  resolvedNumbers: ReadonlyMap<string, number>;
  visiting: Set<string>;
  createPathResolver: (
    effect: HydratedEffect,
    visiting: Set<string>,
    allowPhase2Buckets: boolean
  ) => (path: string) => number;
}): EffectiveNumericValueData {
  const {
    targetPath,
    bucket,
    character,
    pathAdapter,
    effectiveTags,
    suppressedTargets,
    diagnostics,
    resolvedNumbers,
    visiting,
    createPathResolver,
  } = params;

  const base = targetPath.startsWith("derived.")
    ? pathAdapter.computeDerivedValue(character, targetPath, (p) =>
        pathAdapter.getNumericValue(character, p, resolvedNumbers)
      )
    : pathAdapter.readBaseValue(character, targetPath);

  // Deterministic sort ensures identical outcomes regardless of input insertion order
  const sorted = [...bucket].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.opOrder !== b.opOrder) return a.opOrder - b.opOrder;
    if (a.appliedAt !== b.appliedAt) {
      return a.appliedAt.localeCompare(b.appliedAt);
    }
    return a.effectId.localeCompare(b.effectId);
  });

  interface EvaluatedEntry {
    item: PendingSheetModifier;
    value: number;
    suppressed: boolean;
    ignoredByStacking: boolean;
  }

  const entries: EvaluatedEntry[] = [];
  for (const item of sorted) {
    const resolver = createPathResolver(
      item.effect,
      visiting,
      targetPath.startsWith("derived.") || targetPath.startsWith("tracker.")
    );

    const passes = evaluatePredicates(item.modifier.predicate, {
      tags: effectiveTags,
      resolveValue: resolver,
    });
    if (!passes) continue;

    const exprResult = evaluateEffectExpression(item.modifier.value, resolver);
    if (exprResult.warning) {
      diagnostics.push({
        code: exprResult.warning.includes("Division by zero")
          ? EffectDiagnosticCode.DivisionByZero
          : EffectDiagnosticCode.ExpressionError,
        message: exprResult.warning,
        effectId: item.effectId,
        path: targetPath,
      });
    }

    const value =
      item.modifier.op === SheetModifierOpEnum.Add &&
      item.effect.instance.stacks > 1
        ? exprResult.value * item.effect.instance.stacks
        : exprResult.value;

    const suppressed = isModifierSuppressed(
      {
        slug: item.modifier.slug ?? item.effect.definition.slug,
        tags: [...item.effect.definition.tags, ...item.modifier.tags],
      },
      suppressedTargets
    );

    entries.push({
      item,
      value,
      suppressed,
      ignoredByStacking: false,
    });
  }

  // Within each named stackGroup only highest positive AND lowest negative apply
  const groupBestPos = new Map<string, EvaluatedEntry>();
  const groupBestNeg = new Map<string, EvaluatedEntry>();

  for (const entry of entries) {
    const group = entry.item.modifier.stackGroup;
    if (!group || entry.suppressed) continue;
    if (entry.value >= 0) {
      const prev = groupBestPos.get(group);
      if (!prev || entry.value > prev.value) {
        if (prev) prev.ignoredByStacking = true;
        groupBestPos.set(group, entry);
      } else {
        entry.ignoredByStacking = true;
      }
    } else {
      const prev = groupBestNeg.get(group);
      if (!prev || entry.value < prev.value) {
        if (prev) prev.ignoredByStacking = true;
        groupBestNeg.set(group, entry);
      } else {
        entry.ignoredByStacking = true;
      }
    }
  }

  let effective = base;
  const contributions: EffectiveContributionData[] = [];

  for (const entry of entries) {
    const label = entry.item.modifier.label ?? entry.item.effect.effectiveName;
    contributions.push({
      effectId: entry.item.effectId,
      effectName: entry.item.effect.effectiveName,
      slug: entry.item.modifier.slug,
      label,
      op: entry.item.modifier.op,
      value: entry.value,
      stackGroup: entry.item.modifier.stackGroup,
      suppressed: entry.suppressed,
      ignoredByStacking: entry.ignoredByStacking,
    });

    if (entry.suppressed || entry.ignoredByStacking) continue;

    effective = applySheetOp(effective, entry.item.modifier.op, entry.value);

    if (
      entry.item.modifier.min !== undefined &&
      effective < entry.item.modifier.min
    ) {
      effective = entry.item.modifier.min;
      diagnostics.push({
        code: EffectDiagnosticCode.Clamped,
        message: `Clamped '${targetPath}' to min ${entry.item.modifier.min}`,
        effectId: entry.item.effectId,
        path: targetPath,
      });
    }
    if (
      entry.item.modifier.max !== undefined &&
      effective > entry.item.modifier.max
    ) {
      effective = entry.item.modifier.max;
      diagnostics.push({
        code: EffectDiagnosticCode.Clamped,
        message: `Clamped '${targetPath}' to max ${entry.item.modifier.max}`,
        effectId: entry.item.effectId,
        path: targetPath,
      });
    }
  }

  return {
    path: targetPath,
    base,
    effective,
    delta: effective - base,
    contributions,
  };
}
