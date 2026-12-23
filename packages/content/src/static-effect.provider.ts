/**
 * Cached in-memory `IEffectDefinitionProvider` backed by official static MDX/MD
 * mechanics under `packages/content/collections/mechanics/`.
 *
 * @packageDocumentation
 */

import type {
  EffectCatalogEntry,
  EffectCatalogFilter,
  EffectDefinitionData,
  EffectDefinitionRefData,
  IEffectDefinitionProvider,
} from "@realm/common";
import { EffectSourceKind } from "@realm/common";
import { loadAllStaticEffects } from "./effect-loader.util";

/**
 * Serves official validated `EffectDefinitionData` records from `@realm/content`.
 */
export class StaticContentEffectProvider implements IEffectDefinitionProvider {
  private readonly customDir?: string;
  private cache: Map<string, EffectDefinitionData> | null = null;

  /**
   * Initializes the static content effect provider.
   *
   * @param customDir - Optional custom mechanics directory override for testing
   */
  constructor(customDir?: string) {
    this.customDir = customDir;
  }

  /**
   * Lazily loads and caches the static effects map once per provider instance.
   */
  private getIndex(): Map<string, EffectDefinitionData> {
    if (!this.cache) {
      this.cache = loadAllStaticEffects(this.customDir);
    }
    return this.cache;
  }

  /**
   * Clears the cached index (useful after dynamic content reloads or in tests).
   */
  public clearCache(): void {
    this.cache = null;
  }

  /**
   * Resolves an official effect definition by source kind and canonical slug.
   */
  public getByRef(
    source: EffectSourceKind,
    refId: string
  ): Promise<EffectDefinitionData | null> {
    if (
      source !== EffectSourceKind.Content &&
      source !== EffectSourceKind.System
    ) {
      return Promise.resolve(null);
    }
    return Promise.resolve(this.getIndex().get(refId) ?? null);
  }

  /**
   * Batch-resolves multiple official effect references.
   */
  public getManyByRefs(
    refs: readonly EffectDefinitionRefData[]
  ): Promise<Map<string, EffectDefinitionData>> {
    const index = this.getIndex();
    const result = new Map<string, EffectDefinitionData>();

    for (const ref of refs) {
      if (
        ref.source !== EffectSourceKind.Content &&
        ref.source !== EffectSourceKind.System
      ) {
        continue;
      }
      const def = index.get(ref.refId);
      if (def) {
        result.set(`${ref.source}:${ref.refId}`, def);
      }
    }

    return Promise.resolve(result);
  }

  /**
   * Lists official effect definitions matching optional splat, category, and search filters.
   */
  public listAvailable(
    filter: EffectCatalogFilter = {}
  ): Promise<EffectCatalogEntry[]> {
    const index = this.getIndex();
    const needle = filter.search?.trim().toLowerCase();
    const entries: EffectCatalogEntry[] = [];

    for (const definition of index.values()) {
      if (
        filter.splat &&
        definition.splats &&
        definition.splats.length > 0 &&
        !definition.splats.includes(filter.splat)
      ) {
        continue;
      }
      if (filter.category && definition.category !== filter.category) {
        continue;
      }
      if (needle) {
        const hay =
          `${definition.slug} ${definition.name} ${definition.description}`.toLowerCase();
        if (!hay.includes(needle)) {
          continue;
        }
      }
      entries.push({
        source:
          definition.category === "system"
            ? EffectSourceKind.System
            : EffectSourceKind.Content,
        refId: definition.slug,
        definition,
      });
    }

    return Promise.resolve(entries);
  }
}
