/**
 * Cached in-memory `IRuleDefinitionProvider` backed by precompiled JSON shards
 * in `dist/generated/{5th,20th,cod}.json` when available, falling back to
 * on-demand compilation from `packages/content/data/rules/` in dev or tests.
 *
 * @packageDocumentation
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { GameEdition, RuleOriginKind } from "@realm/common";
import type {
  IRuleDefinitionProvider,
  RuleCatalogFilter,
  RuleCatalogSummary,
  RuleDefinitionData,
  RuleDefinitionEntry,
  RuleLookupContext,
  RulePopoverPayload,
  RuleSlug,
} from "@realm/common";
import { renderMdxToMarkdown } from "./mdx-ast.util";
import { buildRulePopover } from "./popover-builder.util";
import { collectRelatedRuleSlugs, loadAllRules } from "./rule-loader.util";

/**
 * Serialized entry written to `dist/generated/<edition>.json` by `compile-content.ts`.
 */
export interface CompiledRuleRecord {
  /** Validated strict rule definition DTO. */
  definition: RuleDefinitionData;
  /** Pre-interpolated clean Markdown body (zero JSX or expressions). */
  bodyMarkdown: string;
  /** Deduplicated related rule slugs collected from mechanics and `<RuleLink>`. */
  relatedSlugs: RuleSlug[];
}

/**
 * Options for configuring `StaticRuleDefinitionProvider`.
 */
export interface StaticRuleProviderOptions {
  /** Custom source directory override (bypasses precompiled JSON shards). */
  customDir?: string;
  /** Optional custom directory containing precompiled `<edition>.json` bundles. */
  generatedDir?: string;
}

/**
 * Resolves the default `dist/generated` directory relative to this module.
 */
function resolveDefaultGeneratedDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidateFromDist = join(currentDir, "generated");
  if (existsSync(candidateFromDist)) {
    return candidateFromDist;
  }

  return join(currentDir, "../dist/generated");
}

/**
 * Serves official validated tabletop rule definitions implementing `IRuleDefinitionProvider`.
 */
export class StaticRuleDefinitionProvider implements IRuleDefinitionProvider {
  private readonly customDir?: string;
  private readonly generatedDir: string;
  private cache: Map<RuleSlug, CompiledRuleRecord> | null = null;

  /**
   * Creates a new `StaticRuleDefinitionProvider`.
   *
   * @param options - Optional directory overrides for testing or custom builds
   */
  constructor(options: StaticRuleProviderOptions = {}) {
    this.customDir = options.customDir;
    this.generatedDir = options.generatedDir ?? resolveDefaultGeneratedDir();
  }

  /**
   * Lazily loads precompiled JSON shards (when no `customDir` is set and shards exist)
   * or compiles rules directly from `data/rules/`.
   */
  private getIndex(): Map<RuleSlug, CompiledRuleRecord> {
    if (this.cache) {
      return this.cache;
    }

    const index = new Map<RuleSlug, CompiledRuleRecord>();
    const editions: GameEdition[] = [
      GameEdition.Fifth,
      GameEdition.Twentieth,
      GameEdition.Cod,
    ];

    const hasPrecompiledShards =
      this.customDir === undefined &&
      editions.every((ed) => existsSync(join(this.generatedDir, `${ed}.json`)));

    if (hasPrecompiledShards) {
      for (const ed of editions) {
        const raw = readFileSync(
          join(this.generatedDir, `${ed}.json`),
          "utf-8"
        );
        const parsed = JSON.parse(raw) as CompiledRuleRecord[];
        for (const record of parsed) {
          index.set(record.definition.slug, record);
        }
      }
      this.cache = index;
      return index;
    }

    // Fallback: compile on demand from source `.mdx` files (tests & dev runs).
    const rules = loadAllRules(this.customDir);
    const resolveRuleName = (slug: RuleSlug): string | undefined =>
      rules.get(slug)?.definition.name;

    for (const [slug, parsed] of rules.entries()) {
      const bodyMarkdown = renderMdxToMarkdown(
        parsed.rawBody,
        parsed.definition,
        parsed.filePath,
        { resolveRuleName, linkFormat: "rule-uri" }
      );
      index.set(slug, {
        definition: parsed.definition,
        bodyMarkdown,
        relatedSlugs: collectRelatedRuleSlugs(parsed),
      });
    }

    this.cache = index;
    return index;
  }

  /**
   * Clears the cached rule index (useful in tests or after recompiling).
   */
  public clearCache(): void {
    this.cache = null;
  }

  /**
   * Converts an internal compiled record to the public `RuleDefinitionEntry` contract.
   */
  private toEntry(record: CompiledRuleRecord): RuleDefinitionEntry {
    return {
      origin: RuleOriginKind.Official,
      definition: record.definition,
      bodyMarkdown: record.bodyMarkdown,
    };
  }

  /**
   * Resolves a single official rule definition by canonical slug.
   *
   * @param slug - Canonical lowercase colon-separated rule slug
   * @param context - Optional edition filter constraining resolution
   * @returns The resolved entry, or `null` when unavailable
   */
  public getBySlug(
    slug: RuleSlug,
    context?: RuleLookupContext
  ): Promise<RuleDefinitionEntry | null> {
    const record = this.getIndex().get(slug);
    if (!record) {
      return Promise.resolve(null);
    }
    if (context?.edition && record.definition.edition !== context.edition) {
      return Promise.resolve(null);
    }
    return Promise.resolve(this.toEntry(record));
  }

  /**
   * Batch-resolves multiple official rule entries keyed by canonical slug.
   *
   * @param slugs - Canonical rule slugs to fetch
   * @param context - Optional edition filter constraining resolution
   * @returns Map from slug to resolved `RuleDefinitionEntry`
   */
  public getManyBySlugs(
    slugs: readonly RuleSlug[],
    context?: RuleLookupContext
  ): Promise<Map<RuleSlug, RuleDefinitionEntry>> {
    const index = this.getIndex();
    const result = new Map<RuleSlug, RuleDefinitionEntry>();

    for (const slug of slugs) {
      const record = index.get(slug);
      if (!record) {
        continue;
      }
      if (context?.edition && record.definition.edition !== context.edition) {
        continue;
      }
      result.set(slug, this.toEntry(record));
    }

    return Promise.resolve(result);
  }

  /**
   * Lists official rule catalog summaries matching optional filter criteria.
   *
   * @param filter - Optional edition, splat, kind, tag, origin, search, and paging filters
   * @returns Matching lightweight `RuleCatalogSummary` entries
   */
  public listCatalog(
    filter: RuleCatalogFilter = {}
  ): Promise<RuleCatalogSummary[]> {
    if (filter.origin && filter.origin !== RuleOriginKind.Official) {
      return Promise.resolve([]);
    }

    const needle = filter.search?.trim().toLowerCase();
    const matches: RuleCatalogSummary[] = [];

    for (const record of this.getIndex().values()) {
      const def = record.definition;
      if (filter.edition && def.edition !== filter.edition) {
        continue;
      }
      if (filter.kind && def.kind !== filter.kind) {
        continue;
      }
      if (filter.splat && !def.splats.includes(filter.splat)) {
        continue;
      }
      if (filter.tag && !def.tags.includes(filter.tag)) {
        continue;
      }
      if (needle) {
        const hay = `${def.slug} ${def.name} ${def.summary}`.toLowerCase();
        if (!hay.includes(needle)) {
          continue;
        }
      }

      matches.push({
        slug: def.slug,
        kind: def.kind,
        origin: RuleOriginKind.Official,
        name: def.name,
        summary: def.summary,
        edition: def.edition,
        splats: def.splats,
        tags: def.tags,
        sources: def.sources,
      });
    }

    const offset = filter.offset ?? 0;
    const end = filter.limit !== undefined ? offset + filter.limit : undefined;
    return Promise.resolve(matches.slice(offset, end));
  }

  /**
   * Resolves an atomic popover payload for displaying an official rule in UIs.
   *
   * @param slug - Canonical rule slug to inspect
   * @param context - Optional edition filter constraining resolution
   * @returns Validated `RulePopoverPayload`, or `null` when unavailable
   */
  public getPopover(
    slug: RuleSlug,
    context?: RuleLookupContext
  ): Promise<RulePopoverPayload | null> {
    const index = this.getIndex();
    const record = index.get(slug);
    if (!record) {
      return Promise.resolve(null);
    }
    if (context?.edition && record.definition.edition !== context.edition) {
      return Promise.resolve(null);
    }
    return Promise.resolve(
      buildRulePopover(this.toEntry(record), {
        relatedSlugs: record.relatedSlugs,
        resolveRuleName: (target) => index.get(target)?.definition.name,
      })
    );
  }
}
