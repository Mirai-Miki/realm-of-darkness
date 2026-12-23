/**
 * Hexagonal ports for source-agnostic effect definition resolution and
 * custom homebrew effect persistence.
 *
 * Keeps `@realm/core` strictly independent from `@realm/content` and `@realm/repositories`.
 *
 * @packageDocumentation
 */

import type { Splat } from "../character/character.definitions";
import type { Snowflake } from "../primitives";
import type {
  CustomEffectScope,
  EffectCategory,
  EffectSourceKind,
} from "./effect-enums.definitions";
import type {
  EffectDefinitionData,
  EffectDefinitionRefData,
} from "./effect-definition.definitions";
import type { CustomEffectRecordData } from "./active-effect.definitions";

/**
 * Scope context passed when looking up chronicle- or user-scoped effect definitions.
 */
export interface EffectProviderLookupContext {
  /** Active chronicle Snowflake ID, if applicable */
  chronicleId?: Snowflake | null;
  /** Acting or owning user Snowflake ID, if applicable */
  userId?: Snowflake;
}

/**
 * Unified catalog entry returned when listing available effects across sources.
 */
export interface EffectCatalogEntry {
  /** Origin source kind (`content`, `custom`, `system`) */
  source: EffectSourceKind;
  /** Canonical lookup key (`slug` for content, Snowflake ID or slug for custom) */
  refId: string;
  /** Validated immutable effect definition */
  definition: EffectDefinitionData;
}

/**
 * Filter criteria for querying effect catalogs.
 */
export interface EffectCatalogFilter extends EffectProviderLookupContext {
  /** Filter to effects supporting this splat (universal effects always match) */
  splat?: Splat;
  /** Filter by semantic category */
  category?: EffectCategory;
  /** Case-insensitive substring search against name, slug, or description */
  search?: string;
}

/**
 * Source-agnostic port implemented by static content loaders, database providers,
 * and composite chains.
 */
export interface IEffectDefinitionProvider {
  /**
   * Resolves a single effect definition by source kind and refId.
   *
   * @param source - Origin source kind
   * @param refId - Canonical slug or record ID
   * @param context - Optional chronicle/user scope for custom definitions
   * @returns The validated definition, or null if not found
   */
  getByRef(
    source: EffectSourceKind,
    refId: string,
    context?: EffectProviderLookupContext
  ): Promise<EffectDefinitionData | null>;

  /**
   * Batch-resolves multiple effect definition references.
   * Keys in the returned Map follow `${source}:${refId}`.
   *
   * @param refs - Array of source+refId descriptors
   * @param context - Optional chronicle/user scope
   * @returns Map keyed by `${source}:${refId}`
   */
  getManyByRefs(
    refs: readonly EffectDefinitionRefData[],
    context?: EffectProviderLookupContext
  ): Promise<Map<string, EffectDefinitionData>>;

  /**
   * Lists accessible effect definitions matching optional filters.
   *
   * @param filter - Optional splat, category, search, and scope filters
   * @returns Array of catalog entries
   */
  listAvailable(filter?: EffectCatalogFilter): Promise<EffectCatalogEntry[]>;
}

/**
 * Input payload for creating a custom homebrew effect record.
 */
export interface CreateCustomEffectInput {
  id?: Snowflake;
  slug: string;
  scope: CustomEffectScope;
  chronicleId?: Snowflake | null;
  creatorUserId: Snowflake;
  splats?: Splat[] | null;
  definition: EffectDefinitionData;
}

/**
 * Input payload for updating a custom homebrew effect record.
 */
export interface UpdateCustomEffectInput {
  id: Snowflake;
  slug?: string;
  splats?: Splat[] | null;
  definition?: EffectDefinitionData;
}

/**
 * Repository gateway port for custom homebrew effect definitions in PostgreSQL.
 */
export interface ICustomEffectRepository {
  /**
   * Finds a custom effect record by Snowflake ID.
   */
  findById(id: Snowflake): Promise<CustomEffectRecordData | null>;

  /**
   * Finds a custom effect record by slug within optional chronicle or user scope.
   */
  findBySlug(
    slug: string,
    context?: EffectProviderLookupContext
  ): Promise<CustomEffectRecordData | null>;

  /**
   * Finds all custom effect records scoped to a chronicle.
   */
  findByChronicle(chronicleId: Snowflake): Promise<CustomEffectRecordData[]>;

  /**
   * Finds all custom effect records created by a user.
   */
  findByUser(userId: Snowflake): Promise<CustomEffectRecordData[]>;

  /**
   * Batch-loads custom effect records by Snowflake IDs.
   */
  findManyByIds(ids: readonly Snowflake[]): Promise<CustomEffectRecordData[]>;

  /**
   * Creates a new custom effect record.
   */
  create(input: CreateCustomEffectInput): Promise<CustomEffectRecordData>;

  /**
   * Updates an existing custom effect record.
   */
  update(input: UpdateCustomEffectInput): Promise<CustomEffectRecordData>;

  /**
   * Deletes a custom effect record by Snowflake ID.
   */
  delete(id: Snowflake): Promise<void>;
}
