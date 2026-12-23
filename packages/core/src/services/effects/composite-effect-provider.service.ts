/**
 * Composite effect definition provider that chains multiple source-agnostic
 * `IEffectDefinitionProvider` implementations (e.g. Custom DB + Static Content).
 *
 * @packageDocumentation
 */

import type {
  ActiveEffectInstanceData,
  EffectCatalogEntry,
  EffectCatalogFilter,
  EffectDefinitionData,
  EffectDefinitionRefData,
  EffectProviderLookupContext,
  EffectSourceKind,
  IEffectDefinitionProvider,
} from "@realm/common";

/**
 * Formats the canonical lookup key for an effect definition reference.
 *
 * @param source - Source kind (`content`, `custom`, `system`)
 * @param refId - Canonical slug or record ID
 * @returns Composite map key `${source}:${refId}`
 */
export function buildEffectRefKey(
  source: EffectSourceKind,
  refId: string
): string {
  return `${source}:${refId}`;
}

/**
 * Chains multiple `IEffectDefinitionProvider` instances in priority order.
 * First provider returning a non-null definition wins for `getByRef`.
 */
export class CompositeEffectDefinitionProvider implements IEffectDefinitionProvider {
  private readonly providers: readonly IEffectDefinitionProvider[];

  /**
   * Creates a composite provider delegating to the supplied providers in order.
   *
   * @param providers - Ordered list of providers (e.g. `[customDbProvider, staticContentProvider]`)
   */
  constructor(providers: readonly IEffectDefinitionProvider[]) {
    this.providers = providers;
  }

  /**
   * Resolves a single reference by checking providers in priority order.
   */
  public async getByRef(
    source: EffectSourceKind,
    refId: string,
    context?: EffectProviderLookupContext
  ): Promise<EffectDefinitionData | null> {
    for (const provider of this.providers) {
      const found = await provider.getByRef(source, refId, context);
      if (found) {
        return found;
      }
    }
    return null;
  }

  /**
   * Batch-resolves multiple references across all configured providers.
   */
  public async getManyByRefs(
    refs: readonly EffectDefinitionRefData[],
    context?: EffectProviderLookupContext
  ): Promise<Map<string, EffectDefinitionData>> {
    const resolved = new Map<string, EffectDefinitionData>();
    if (refs.length === 0) {
      return resolved;
    }

    const remaining = new Map<string, EffectDefinitionRefData>();
    for (const ref of refs) {
      remaining.set(buildEffectRefKey(ref.source, ref.refId), ref);
    }

    for (const provider of this.providers) {
      if (remaining.size === 0) break;
      const batch = await provider.getManyByRefs(
        [...remaining.values()],
        context
      );
      for (const [key, definition] of batch.entries()) {
        if (!resolved.has(key)) {
          resolved.set(key, definition);
          remaining.delete(key);
        }
      }
    }

    return resolved;
  }

  /**
   * Aggregates catalog entries from all configured providers, deduplicating by `${source}:${refId}`.
   */
  public async listAvailable(
    filter?: EffectCatalogFilter
  ): Promise<EffectCatalogEntry[]> {
    const seen = new Set<string>();
    const results: EffectCatalogEntry[] = [];

    for (const provider of this.providers) {
      const entries = await provider.listAvailable(filter);
      for (const entry of entries) {
        const key = buildEffectRefKey(entry.source, entry.refId);
        if (!seen.has(key)) {
          seen.add(key);
          results.push(entry);
        }
      }
    }

    return results;
  }

  /**
   * Helper that extracts all external `definitionRef` entries from a character's
   * `activeEffects` list and batch-resolves them into a single lookup map ready for
   * synchronous `EffectResolutionEngine.resolve(...)`.
   *
   * @param activeEffects - Active effect instances attached to a character
   * @param context - Optional chronicle/user scope for custom DB lookups
   * @returns Map keyed by `${source}:${refId}`
   */
  public async resolveForActiveEffects(
    activeEffects: readonly ActiveEffectInstanceData[],
    context?: EffectProviderLookupContext
  ): Promise<Map<string, EffectDefinitionData>> {
    const refs: EffectDefinitionRefData[] = [];
    const seen = new Set<string>();

    for (const instance of activeEffects) {
      if (instance.definitionRef && !instance.inlineDefinition) {
        const key = buildEffectRefKey(
          instance.definitionRef.source,
          instance.definitionRef.refId
        );
        if (!seen.has(key)) {
          seen.add(key);
          refs.push(instance.definitionRef);
        }
      }
    }

    return this.getManyByRefs(refs, context);
  }
}
