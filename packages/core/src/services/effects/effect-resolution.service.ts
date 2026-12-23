/**
 * Pure, synchronous, deterministic two-phase Effect Resolution Engine.
 *
 * Phase 1 (`base_traits`): resolves sheet modifiers targeting attributes, skills, stats, powers, and `sheet.*`.
 * Phase 2 (`derived_stats`): recomputes virtual `derived.*` stats from Phase 1 values and resolves
 * modifiers targeting `derived.*` and `tracker.*.max`.
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectInstanceData,
  CharacterData,
  EffectDefinitionData,
  EffectDiagnosticData,
  EffectiveNumericValueData,
  GrantModifierData,
  RollModifierData,
  SuppressModifierData,
} from "@realm/common";
import { EffectDiagnosticCode } from "@realm/common";
import { CharacterPathAdapter } from "./character-path-adapter.service";
import { buildEffectRefKey } from "./composite-effect-provider.service";
import {
  DEFAULT_OP_ORDER,
  isDerivedPhaseTarget,
  resolveSheetTargetBucket,
  type HydratedEffect,
  type PendingSheetModifier,
} from "./effect-bucket-resolver.util";
import { evaluatePredicates } from "./effect-predicate.util";

export {
  isModifierSuppressed,
  type HydratedEffect,
} from "./effect-bucket-resolver.util";

/**
 * Complete non-destructive resolved projection of a character sheet.
 */
export interface ResolvedCharacterSheet {
  /** Unmodified base character DTO */
  base: CharacterData;
  /** Resolved effective numeric values with full contribution traces keyed by canonical path */
  effectiveStats: ReadonlyMap<string, EffectiveNumericValueData>;
  /** Combined base + granted predicate tags */
  effectiveTags: ReadonlySet<string>;
  /** Set of modifier tags/slugs suppressed by active `suppress` modifiers */
  suppressedTargets: ReadonlySet<string>;
  /** Temporary skill specialties granted by active effects, keyed by skill name */
  grantedSpecialties: ReadonlyMap<string, readonly string[]>;
  /** Hydrated enabled effects available for Phase 3 roll evaluation */
  resolvedEffects: readonly HydratedEffect[];
  /** Non-fatal diagnostics (missing refs, cycles, division by zero, clamps) */
  diagnostics: readonly EffectDiagnosticData[];
}

/**
 * Pure deterministic solver computing effective character sheets from base data and active effects.
 */
export class EffectResolutionEngine {
  private readonly pathAdapter: CharacterPathAdapter;

  /**
   * Creates a new `EffectResolutionEngine`.
   *
   * @param pathAdapter - Optional custom path adapter
   */
  constructor(pathAdapter?: CharacterPathAdapter) {
    this.pathAdapter = pathAdapter ?? new CharacterPathAdapter();
  }

  /**
   * Resolves all active effects attached to a character sheet without mutating base data.
   *
   * @param character - Base character DTO
   * @param definitionsMap - Pre-fetched external definitions keyed by `${source}:${refId}` or `refId`
   * @returns Non-destructive `ResolvedCharacterSheet` with full audit traces
   */
  public resolve(
    character: CharacterData,
    definitionsMap: ReadonlyMap<string, EffectDefinitionData> = new Map()
  ): ResolvedCharacterSheet {
    const diagnostics: EffectDiagnosticData[] = [];
    const activeEffects: ActiveEffectInstanceData[] =
      "activeEffects" in character && Array.isArray(character.activeEffects)
        ? character.activeEffects
        : [];

    const hydratedEffects = this.hydrateEffects(
      activeEffects,
      definitionsMap,
      diagnostics
    );
    const enabledEffects = hydratedEffects.filter((h) => h.instance.enabled);

    // 1. Collect base tags + grant tags + suppress targets
    const effectiveTags = this.pathAdapter.collectBaseTags(character);
    const suppressedTargets = new Set<string>();
    const grantedSpecialties = new Map<string, string[]>();

    for (const effect of enabledEffects) {
      for (const tag of effect.definition.tags) effectiveTags.add(tag);
      for (const mod of effect.modifiers) {
        if (mod.kind === "grant" && mod.grantType === "tag") {
          const predOk = evaluatePredicates(mod.predicate, {
            tags: effectiveTags,
            resolveValue: (p) => this.pathAdapter.readBaseValue(character, p),
          });
          if (predOk) effectiveTags.add(mod.target);
        }
      }
    }

    for (const effect of enabledEffects) {
      for (const mod of effect.modifiers) {
        if (mod.kind === "suppress") {
          this.applySuppressModifier(
            mod,
            character,
            effectiveTags,
            suppressedTargets
          );
        }
      }
    }

    // 2. Partition sheet modifiers into Phase 1 (BaseTraits) and Phase 2 (DerivedStats)
    const phase1Buckets = new Map<string, PendingSheetModifier[]>();
    const phase2Buckets = new Map<string, PendingSheetModifier[]>();

    for (const effect of enabledEffects) {
      for (const mod of effect.modifiers) {
        if (mod.kind !== "sheet") continue;
        for (const targetPath of this.pathAdapter.expandTargetPaths(
          character,
          mod.target
        )) {
          const item: PendingSheetModifier = {
            effect,
            modifier: mod,
            targetPath,
            priority: mod.priority ?? DEFAULT_OP_ORDER[mod.op],
            opOrder: DEFAULT_OP_ORDER[mod.op],
            appliedAt: effect.instance.appliedAt,
            effectId: effect.instance.id,
          };
          const bucketMap = isDerivedPhaseTarget(targetPath, mod.phase)
            ? phase2Buckets
            : phase1Buckets;
          const list = bucketMap.get(targetPath) ?? [];
          list.push(item);
          bucketMap.set(targetPath, list);
        }
      }
    }

    const effectiveStats = new Map<string, EffectiveNumericValueData>();
    const resolvedNumbers = new Map<string, number>();

    const createPathResolver = (
      effect: HydratedEffect,
      visiting: Set<string>,
      allowPhase2Buckets: boolean
    ): ((path: string) => number) => {
      return (rawPath: string): number => {
        if (rawPath.startsWith("trigger.")) {
          return (
            effect.instance.contextValues[rawPath.slice("trigger.".length)] ?? 0
          );
        }
        if (rawPath === "effect.stacks") return effect.instance.stacks;
        if (visiting.has(rawPath)) {
          diagnostics.push({
            code: EffectDiagnosticCode.CycleDetected,
            message: `Circular reference detected while evaluating '@${rawPath}'`,
            effectId: effect.instance.id,
            path: rawPath,
          });
          return 0;
        }
        if (resolvedNumbers.has(rawPath)) {
          return resolvedNumbers.get(rawPath) ?? 0;
        }

        const pendingBucket =
          phase1Buckets.get(rawPath) ??
          (allowPhase2Buckets ? phase2Buckets.get(rawPath) : undefined);

        if (pendingBucket && pendingBucket.length > 0) {
          visiting.add(rawPath);
          const resolved = resolveSheetTargetBucket({
            targetPath: rawPath,
            bucket: pendingBucket,
            character,
            pathAdapter: this.pathAdapter,
            effectiveTags,
            suppressedTargets,
            diagnostics,
            resolvedNumbers,
            visiting,
            createPathResolver,
          });
          visiting.delete(rawPath);
          effectiveStats.set(rawPath, resolved);
          resolvedNumbers.set(rawPath, resolved.effective);
          return resolved.effective;
        }

        if (rawPath.startsWith("derived.")) {
          return this.pathAdapter.computeDerivedValue(
            character,
            rawPath,
            (subPath) =>
              resolvedNumbers.get(subPath) ??
              this.pathAdapter.readBaseValue(character, subPath)
          );
        }

        return this.pathAdapter.readBaseValue(character, rawPath);
      };
    };

    // 3. Execute Phase 1 (`base_traits`)
    for (const [targetPath, bucket] of phase1Buckets.entries()) {
      if (effectiveStats.has(targetPath)) continue;
      const resolved = resolveSheetTargetBucket({
        targetPath,
        bucket,
        character,
        pathAdapter: this.pathAdapter,
        effectiveTags,
        suppressedTargets,
        diagnostics,
        resolvedNumbers,
        visiting: new Set<string>([targetPath]),
        createPathResolver,
      });
      effectiveStats.set(targetPath, resolved);
      resolvedNumbers.set(targetPath, resolved.effective);
    }

    // Re-evaluate dynamic health tags after potential base stat changes
    for (const tag of this.pathAdapter.collectBaseTags(character, (p) =>
      this.pathAdapter.getNumericValue(character, p, resolvedNumbers)
    )) {
      effectiveTags.add(tag);
    }

    // 4. Execute Phase 2 (`derived_stats` and `tracker.*.max`)
    for (const [targetPath, bucket] of phase2Buckets.entries()) {
      if (effectiveStats.has(targetPath)) continue;
      const resolved = resolveSheetTargetBucket({
        targetPath,
        bucket,
        character,
        pathAdapter: this.pathAdapter,
        effectiveTags,
        suppressedTargets,
        diagnostics,
        resolvedNumbers,
        visiting: new Set<string>([targetPath]),
        createPathResolver: (eff, vis) => createPathResolver(eff, vis, true),
      });
      effectiveStats.set(targetPath, resolved);
      resolvedNumbers.set(targetPath, resolved.effective);
    }

    // 5. Collect granted specialties once tags and Phase 1/2 stats are finalized
    for (const effect of enabledEffects) {
      for (const mod of effect.modifiers) {
        if (mod.kind === "grant" && mod.grantType === "specialty") {
          this.collectSpecialtyGrant(
            mod,
            character,
            effectiveTags,
            resolvedNumbers,
            grantedSpecialties
          );
        }
      }
    }

    return {
      base: character,
      effectiveStats,
      effectiveTags,
      suppressedTargets,
      grantedSpecialties,
      resolvedEffects: enabledEffects,
      diagnostics,
    };
  }

  /**
   * Returns the resolved numeric value for a canonical path, falling back to base data.
   */
  public getEffectiveStatValue(
    resolvedSheet: ResolvedCharacterSheet,
    path: string
  ): number {
    const existing = resolvedSheet.effectiveStats.get(path);
    if (existing) return existing.effective;
    if (path.startsWith("derived.")) {
      return this.pathAdapter.computeDerivedValue(
        resolvedSheet.base,
        path,
        (p) => this.getEffectiveStatValue(resolvedSheet, p)
      );
    }
    return this.pathAdapter.readBaseValue(resolvedSheet.base, path);
  }

  /**
   * Returns merged base + effect-granted specialties for a given skill key.
   */
  public getEffectiveSpecialties(
    resolvedSheet: ResolvedCharacterSheet,
    skillKey: string
  ): readonly string[] {
    const normalized = skillKey.replace(/^skill\./, "");
    const rawSkills = (
      resolvedSheet.base as unknown as {
        skills?: Record<string, { specialties?: readonly string[] }>;
      }
    ).skills;
    const baseSpecs = rawSkills?.[normalized]?.specialties ?? [];
    const granted = resolvedSheet.grantedSpecialties.get(normalized) ?? [];
    return [...new Set([...baseSpecs, ...granted])];
  }

  /**
   * Filters roll modifiers from a hydrated sheet (convenience helper for callers).
   */
  public getCandidateRollModifiers(
    resolvedSheet: ResolvedCharacterSheet
  ): Array<{ effect: HydratedEffect; modifier: RollModifierData }> {
    const results: Array<{
      effect: HydratedEffect;
      modifier: RollModifierData;
    }> = [];
    for (const effect of resolvedSheet.resolvedEffects) {
      for (const modifier of effect.modifiers) {
        if (modifier.kind === "roll") results.push({ effect, modifier });
      }
    }
    return results;
  }

  private hydrateEffects(
    instances: readonly ActiveEffectInstanceData[],
    definitionsMap: ReadonlyMap<string, EffectDefinitionData>,
    diagnostics: EffectDiagnosticData[]
  ): HydratedEffect[] {
    const hydrated: HydratedEffect[] = [];

    for (const instance of instances) {
      let baseDef: EffectDefinitionData | undefined = instance.inlineDefinition;
      if (!baseDef && instance.definitionRef) {
        const key = buildEffectRefKey(
          instance.definitionRef.source,
          instance.definitionRef.refId
        );
        baseDef =
          definitionsMap.get(key) ??
          definitionsMap.get(instance.definitionRef.refId);
      }

      if (!baseDef) {
        diagnostics.push({
          code: EffectDiagnosticCode.UnresolvedReference,
          message: `Effect definition not found for '${instance.cachedName}'`,
          effectId: instance.id,
          path: instance.definitionRef
            ? `${instance.definitionRef.source}:${instance.definitionRef.refId}`
            : undefined,
        });
        continue;
      }

      hydrated.push({
        instance,
        definition: baseDef,
        effectiveName: instance.overrides?.name ?? baseDef.name,
        modifiers: instance.overrides?.modifiers ?? baseDef.modifiers,
      });
    }

    return hydrated;
  }

  private applySuppressModifier(
    mod: SuppressModifierData,
    character: CharacterData,
    tags: ReadonlySet<string>,
    suppressedTargets: Set<string>
  ): void {
    const passes = evaluatePredicates(mod.predicate, {
      tags,
      resolveValue: (p) => this.pathAdapter.readBaseValue(character, p),
    });
    if (passes) suppressedTargets.add(mod.targetTagOrSlug);
  }

  private collectSpecialtyGrant(
    mod: GrantModifierData,
    character: CharacterData,
    tags: ReadonlySet<string>,
    resolvedNumbers: ReadonlyMap<string, number>,
    grantedSpecialties: Map<string, string[]>
  ): void {
    if (!mod.value) return;
    const passes = evaluatePredicates(mod.predicate, {
      tags,
      resolveValue: (p) =>
        this.pathAdapter.getNumericValue(character, p, resolvedNumbers),
    });
    if (!passes) return;
    const skillKey = mod.target.replace(/^skill\./, "");
    const existing = grantedSpecialties.get(skillKey) ?? [];
    if (!existing.includes(mod.value)) {
      grantedSpecialties.set(skillKey, [...existing, mod.value]);
    }
  }
}
