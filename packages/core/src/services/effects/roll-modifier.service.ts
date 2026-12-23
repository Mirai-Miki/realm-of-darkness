/**
 * Phase 3 Roll Modifier Evaluator.
 *
 * Matches active `roll` modifiers against a `RollContextData`, applies default
 * `ApplicationMode` semantics (`auto` vs `optional` vs `manual`), honors caller-owned
 * per-roll include/exclude overrides, enforces `stackGroup` rules, and returns a
 * complete breakdown for Discord / API roll cards.
 *
 * @packageDocumentation
 */

import type {
  EvaluatedRollModifierData,
  RollContextData,
  RollEvaluationFlagsData,
  RollEvaluationOverridesData,
  RollEvaluationResultData,
  RollModifierData,
} from "@realm/common";
import { ApplicationMode, RollModifierOp, RollRuleFlag } from "@realm/common";
import { CharacterPathAdapter } from "./character-path-adapter.service";
import { evaluateEffectExpression } from "./effect-expression.util";
import { evaluatePredicates } from "./effect-predicate.util";
import {
  EffectResolutionEngine,
  isModifierSuppressed,
  type HydratedEffect,
  type ResolvedCharacterSheet,
} from "./effect-resolution.service";

interface MatchedCandidate {
  effect: HydratedEffect;
  modifier: RollModifierData;
  evaluated: EvaluatedRollModifierData;
  numericValue: number;
  suppressed: boolean;
  excluded: boolean;
  active: boolean;
}

/**
 * Formats a signed numeric delta (e.g. `+2` or `-1`).
 */
function formatSigned(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

/**
 * Service executing Phase 3 roll modifier resolution against a `ResolvedCharacterSheet`.
 */
export class RollModifierService {
  private readonly pathAdapter: CharacterPathAdapter;
  private readonly resolutionEngine: EffectResolutionEngine;

  /**
   * Initializes the roll modifier service.
   *
   * @param pathAdapter - Optional custom path adapter
   * @param resolutionEngine - Optional custom resolution engine
   */
  constructor(
    pathAdapter?: CharacterPathAdapter,
    resolutionEngine?: EffectResolutionEngine
  ) {
    this.pathAdapter = pathAdapter ?? new CharacterPathAdapter();
    this.resolutionEngine =
      resolutionEngine ?? new EffectResolutionEngine(this.pathAdapter);
  }

  /**
   * Builds the full set of roll selectors and predicate tags from a `RollContextData`.
   */
  public buildRollSelectorsAndTags(
    resolvedSheet: ResolvedCharacterSheet,
    rollContext: RollContextData
  ): { selectors: Set<string>; tags: Set<string> } {
    const selectors = new Set<string>([
      "all",
      `roll:${rollContext.rollKind}`,
      `roller:${rollContext.rollerType}`,
    ]);
    const tags = new Set<string>(resolvedSheet.effectiveTags);

    for (const tag of rollContext.tags) {
      tags.add(tag);
      selectors.add(tag);
    }

    if (rollContext.targetTags) {
      for (const targetTag of rollContext.targetTags) {
        tags.add(`target:${targetTag}`);
      }
    }

    for (const trait of rollContext.traits) {
      const normalized = trait.replace(/^(attribute|skill)\./, "");
      selectors.add(`trait:${trait}`);
      selectors.add(`trait:${normalized}`);
      tags.add(`trait:${trait}`);
      tags.add(`trait:${normalized}`);

      const isAttr = trait.startsWith("attribute.");
      const isSkill = trait.startsWith("skill.");
      if (!isAttr && !isSkill) {
        const attrs = (
          resolvedSheet.base as unknown as {
            attributes?: Record<string, unknown>;
          }
        ).attributes;
        const kindPrefix = attrs && normalized in attrs ? "attribute" : "skill";
        selectors.add(`trait:${kindPrefix}.${normalized}`);
        tags.add(`trait:${kindPrefix}.${normalized}`);
      }

      const categories = this.pathAdapter.getTraitCategories(
        resolvedSheet.base.splat,
        normalized
      );
      for (const cat of categories) {
        selectors.add(`category:${cat}`);
        tags.add(`category:${cat}`);
      }
    }

    return { selectors, tags };
  }

  /**
   * Evaluates all roll modifiers matching the given roll context and caller overrides.
   *
   * @param resolvedSheet - Output of `EffectResolutionEngine.resolve(...)`
   * @param rollContext - Description of the roll being built or executed
   * @param overrides - Caller-owned per-roll include/exclude overrides
   * @returns Aggregated numeric deltas, flags, toggle lists, and breakdown lines
   */
  public evaluate(
    resolvedSheet: ResolvedCharacterSheet,
    rollContext: RollContextData,
    overrides: Partial<RollEvaluationOverridesData> = {}
  ): RollEvaluationResultData {
    const excludedEffectIds = new Set(overrides.excludedEffectIds ?? []);
    const includedEffectIds = new Set(overrides.includedEffectIds ?? []);
    const excludedSlugs = new Set(overrides.excludedModifierSlugs ?? []);

    const { selectors, tags } = this.buildRollSelectorsAndTags(
      resolvedSheet,
      rollContext
    );

    const candidates: MatchedCandidate[] = [];

    for (const effect of resolvedSheet.resolvedEffects) {
      for (const modifier of effect.modifiers) {
        if (modifier.kind !== "roll") continue;

        const selectorMatches = modifier.selectors.some((sel) =>
          selectors.has(sel)
        );
        if (!selectorMatches) continue;

        const resolvePath = (path: string): number => {
          if (path.startsWith("trigger.")) {
            return (
              effect.instance.contextValues[path.slice("trigger.".length)] ?? 0
            );
          }
          if (path === "effect.stacks") {
            return effect.instance.stacks;
          }
          return this.resolutionEngine.getEffectiveStatValue(
            resolvedSheet,
            path
          );
        };

        const predicatePasses = evaluatePredicates(modifier.predicate, {
          tags,
          resolveValue: resolvePath,
        });
        if (!predicatePasses) continue;

        const exprValue =
          modifier.value !== undefined
            ? evaluateEffectExpression(modifier.value, resolvePath).value
            : 0;

        const numericValue =
          modifier.op === RollModifierOp.Add && effect.instance.stacks > 1
            ? exprValue * effect.instance.stacks
            : exprValue;

        const suppressed = isModifierSuppressed(
          {
            slug: modifier.slug ?? effect.definition.slug,
            tags: [...effect.definition.tags, ...modifier.tags],
          },
          resolvedSheet.suppressedTargets
        );

        const modSlug = modifier.slug;
        const explicitlyExcluded =
          excludedEffectIds.has(effect.instance.id) ||
          (modSlug !== undefined && excludedSlugs.has(modSlug));
        const explicitlyIncluded = includedEffectIds.has(effect.instance.id);

        // Optional and Manual default to inactive until explicitly included by caller
        const active =
          modifier.applicationMode === ApplicationMode.Auto
            ? !explicitlyExcluded
            : explicitlyIncluded && !explicitlyExcluded;

        const label = modifier.label ?? effect.effectiveName;
        candidates.push({
          effect,
          modifier,
          numericValue,
          suppressed,
          excluded:
            modifier.applicationMode === ApplicationMode.Auto &&
            explicitlyExcluded,
          active,
          evaluated: {
            effectId: effect.instance.id,
            effectName: effect.effectiveName,
            slug: modifier.slug,
            label,
            target: modifier.target,
            op: modifier.target ? modifier.op : undefined,
            value: modifier.target ? numericValue : undefined,
            flag: modifier.flag,
            applicationMode: modifier.applicationMode,
            stackGroup: modifier.stackGroup,
            selectors: [...modifier.selectors],
            ignoredByStacking: false,
          },
        });
      }
    }

    // Sort deterministically by priority -> effectId
    candidates.sort((a, b) => {
      if (a.modifier.priority !== b.modifier.priority) {
        return a.modifier.priority - b.modifier.priority;
      }
      return a.effect.instance.id.localeCompare(b.effect.instance.id);
    });

    // Enforce stackGroup on active, non-suppressed numeric roll modifiers
    const groupBestPos = new Map<string, MatchedCandidate>();
    const groupBestNeg = new Map<string, MatchedCandidate>();

    for (const c of candidates) {
      if (!c.active || c.suppressed || !c.modifier.target) continue;
      const group = c.modifier.stackGroup;
      if (!group) continue;
      const groupKey = `${c.modifier.target}:${group}`;

      if (c.numericValue >= 0) {
        const prev = groupBestPos.get(groupKey);
        if (!prev || c.numericValue > prev.numericValue) {
          if (prev) prev.evaluated.ignoredByStacking = true;
          groupBestPos.set(groupKey, c);
        } else {
          c.evaluated.ignoredByStacking = true;
        }
      } else {
        const prev = groupBestNeg.get(groupKey);
        if (!prev || c.numericValue < prev.numericValue) {
          if (prev) prev.evaluated.ignoredByStacking = true;
          groupBestNeg.set(groupKey, c);
        } else {
          c.evaluated.ignoredByStacking = true;
        }
      }
    }

    let poolDelta = 0;
    let difficultyDelta = 0;
    let autoSuccesses = 0;
    let secondaryDiceDelta = 0;
    let explodeThresholdOverride: number | undefined;

    const flags: RollEvaluationFlagsData = {
      grantSpecialty: false,
      rouseReroll: false,
      rageReroll: false,
      forceRote: false,
      ignoreWoundPenalty: false,
    };

    const appliedModifiers: EvaluatedRollModifierData[] = [];
    const availableOptionalModifiers: EvaluatedRollModifierData[] = [];
    const excludedModifiers: EvaluatedRollModifierData[] = [];
    const suppressedModifiers: EvaluatedRollModifierData[] = [];
    const breakdown: string[] = [];

    for (const c of candidates) {
      if (c.suppressed) {
        suppressedModifiers.push(c.evaluated);
        continue;
      }

      if (c.excluded) {
        excludedModifiers.push(c.evaluated);
        continue;
      }

      if (!c.active) {
        availableOptionalModifiers.push(c.evaluated);
        continue;
      }

      appliedModifiers.push(c.evaluated);

      if (c.evaluated.ignoredByStacking) {
        continue;
      }

      if (c.modifier.flag) {
        switch (c.modifier.flag) {
          case RollRuleFlag.GrantSpecialty:
            flags.grantSpecialty = true;
            break;
          case RollRuleFlag.RouseReroll:
            flags.rouseReroll = true;
            break;
          case RollRuleFlag.RageReroll:
            flags.rageReroll = true;
            break;
          case RollRuleFlag.ForceRote:
            flags.forceRote = true;
            break;
          case RollRuleFlag.IgnoreWoundPenalty:
            flags.ignoreWoundPenalty = true;
            break;
          case RollRuleFlag.CancelOnes:
            flags.cancelOnes = true;
            break;
          case RollRuleFlag.NoCancelOnes:
            flags.cancelOnes = false;
            break;
        }
        breakdown.push(`${c.evaluated.label} [${c.modifier.flag}]`);
      }

      if (!c.modifier.target) continue;

      switch (c.modifier.target) {
        case "pool":
          poolDelta += c.numericValue;
          breakdown.push(
            `${c.evaluated.label} (${formatSigned(c.numericValue)})`
          );
          break;
        case "difficulty":
          difficultyDelta += c.numericValue;
          breakdown.push(
            `${c.evaluated.label} (Diff ${formatSigned(c.numericValue)})`
          );
          break;
        case "auto_successes":
          autoSuccesses += c.numericValue;
          breakdown.push(
            `${c.evaluated.label} (${formatSigned(c.numericValue)} auto succ.)`
          );
          break;
        case "secondary_dice":
          secondaryDiceDelta += c.numericValue;
          breakdown.push(
            `${c.evaluated.label} (${formatSigned(c.numericValue)} sec. dice)`
          );
          break;
        case "explode_threshold":
          explodeThresholdOverride = Math.max(
            8,
            Math.min(11, Math.round(c.numericValue))
          );
          breakdown.push(
            `${c.evaluated.label} (Explode ${explodeThresholdOverride}+)`
          );
          break;
      }
    }

    return {
      poolDelta,
      difficultyDelta,
      autoSuccesses,
      secondaryDiceDelta,
      explodeThresholdOverride,
      flags,
      appliedModifiers,
      availableOptionalModifiers,
      excludedModifiers,
      suppressedModifiers,
      matchedSelectors: [...selectors],
      breakdown,
    };
  }
}
