/**
 * Hexagonal ports for source-agnostic rule definition resolution and
 * custom homebrew rule persistence.
 *
 * Keeps domain services strictly decoupled from concrete static loaders and
 * database repository implementations.
 *
 * @packageDocumentation
 */

import type { Splat } from "../character/character.definitions";
import type { GameEdition } from "../chronicle.definitions";
import type { CustomEffectScope } from "../effects/effect-enums.definitions";
import type { Snowflake } from "../primitives";
import type { RuleDefinitionData } from "./rule-definition.union";
import type {
  CustomRuleRecordData,
  RuleCatalogSummary,
  RulePopoverPayload,
} from "./rule-popover.definitions";
import type {
  RuleKind,
  RuleOriginKind,
  RuleSlug,
} from "./rule-primitives.definitions";

/**
 * Scope context supplied when resolving chronicle- or user-scoped rule definitions.
 */
export interface RuleLookupContext {
  /** Active chronicle Snowflake ID, if applicable. */
  chronicleId?: Snowflake | null;
  /** Acting or owning user Snowflake ID, if applicable. */
  userId?: Snowflake;
  /** Optional game edition filter constraining resolution. */
  edition?: GameEdition;
}

/**
 * Filter criteria used when listing or searching available rule definitions.
 */
export interface RuleCatalogFilter extends RuleLookupContext {
  /** Restrict results to rules compatible with the specified splat. */
  splat?: Splat;
  /** Restrict results to a single rule kind discriminator. */
  kind?: RuleKind;
  /** Restrict results to rules carrying a specific tag. */
  tag?: string;
  /** Restrict results to official static rules or custom homebrew records. */
  origin?: RuleOriginKind;
  /** Case-insensitive substring query against name, slug, or summary. */
  search?: string;
  /** Optional maximum number of catalog entries to return. */
  limit?: number;
  /** Optional offset for paginated catalog queries. */
  offset?: number;
}

/**
 * Resolved rule entry paired with its origin, body text, and optional metadata.
 */
export interface RuleDefinitionEntry {
  /** Origin classification (`official` or `custom`). */
  origin: RuleOriginKind;
  /** Validated strict rule definition DTO. */
  definition: RuleDefinitionData;
  /** Framework-agnostic Markdown body accompanying the rule. */
  bodyMarkdown: string;
  /** Optional consumer-resolved canonical path or route segment. */
  canonicalPath?: string;
  /** Database Snowflake ID when `origin` is `custom`. */
  customRecordId?: Snowflake;
}

/**
 * Source-agnostic port implemented by static rule providers, database
 * providers, and composite fallback chains.
 */
export interface IRuleDefinitionProvider {
  /**
   * Resolves a single rule entry by its canonical slug.
   *
   * @param slug - Canonical lowercase colon-separated rule slug
   * @param context - Optional chronicle, user, or edition lookup context
   * @returns The resolved rule entry, or `null` when unavailable
   */
  getBySlug(
    slug: RuleSlug,
    context?: RuleLookupContext
  ): Promise<RuleDefinitionEntry | null>;

  /**
   * Batch-resolves multiple rule entries keyed by canonical slug.
   *
   * @param slugs - Canonical rule slugs to look up
   * @param context - Optional chronicle, user, or edition lookup context
   * @returns Map from canonical slug to resolved rule entry
   */
  getManyBySlugs(
    slugs: readonly RuleSlug[],
    context?: RuleLookupContext
  ): Promise<Map<RuleSlug, RuleDefinitionEntry>>;

  /**
   * Lists accessible rule catalog summaries matching optional filter criteria.
   *
   * @param filter - Optional scope, edition, splat, kind, tag, search, and paging filters
   * @returns Array of lightweight catalog summary DTOs
   */
  listCatalog(filter?: RuleCatalogFilter): Promise<RuleCatalogSummary[]>;

  /**
   * Resolves an atomic popover payload for displaying a rule in client UIs.
   *
   * @param slug - Canonical rule slug to inspect
   * @param context - Optional chronicle, user, or edition lookup context
   * @returns The popover payload, or `null` when unavailable
   */
  getPopover(
    slug: RuleSlug,
    context?: RuleLookupContext
  ): Promise<RulePopoverPayload | null>;
}

/**
 * Input payload for creating a custom homebrew rule record.
 */
export interface CreateCustomRuleInput {
  /** Optional caller-generated Snowflake ID. */
  id?: Snowflake;
  /** Canonical rule slug matching `data.slug`. */
  slug: RuleSlug;
  /** Persistence ownership scope (`chronicle` or `user`). */
  scope: CustomEffectScope;
  /** Target chronicle Snowflake ID when scoped to a chronicle. */
  chronicleId?: Snowflake | null;
  /** Snowflake ID of the user creating the custom rule. */
  creatorUserId: Snowflake;
  /** Validated strict rule definition payload. */
  data: RuleDefinitionData;
  /** Validated Markdown body text for the custom rule. */
  bodyMarkdown: string;
}

/**
 * Input payload for updating an existing custom homebrew rule record.
 */
export interface UpdateCustomRuleInput {
  /** Snowflake ID of the custom rule record to update. */
  id: Snowflake;
  /** Optional updated canonical slug (must match `data.slug` if both are supplied). */
  slug?: RuleSlug;
  /** Optional replacement rule definition payload. */
  data?: RuleDefinitionData;
  /** Optional replacement Markdown body text. */
  bodyMarkdown?: string;
}

/**
 * Repository gateway port for persisted custom homebrew rule definitions.
 */
export interface ICustomRuleDefinitionRepository {
  /**
   * Finds a custom rule record by its Snowflake ID.
   *
   * @param id - Record Snowflake ID
   * @returns The custom rule record, or `null` if not found
   */
  findById(id: Snowflake): Promise<CustomRuleRecordData | null>;

  /**
   * Finds a custom rule record by slug within an optional lookup context.
   *
   * @param slug - Canonical rule slug
   * @param context - Optional chronicle, user, or edition scope
   * @returns The matching custom rule record, or `null` if not found
   */
  findBySlug(
    slug: RuleSlug,
    context?: RuleLookupContext
  ): Promise<CustomRuleRecordData | null>;

  /**
   * Finds all custom rule records scoped to a specific chronicle.
   *
   * @param chronicleId - Chronicle Snowflake ID
   * @returns Array of custom rule records belonging to the chronicle
   */
  findByChronicle(chronicleId: Snowflake): Promise<CustomRuleRecordData[]>;

  /**
   * Finds all custom rule records created by a specific user.
   *
   * @param userId - Creator user Snowflake ID
   * @returns Array of custom rule records authored by the user
   */
  findByUser(userId: Snowflake): Promise<CustomRuleRecordData[]>;

  /**
   * Batch-loads custom rule records by Snowflake IDs.
   *
   * @param ids - Array of record Snowflake IDs
   * @returns Array of matching custom rule records
   */
  findManyByIds(ids: readonly Snowflake[]): Promise<CustomRuleRecordData[]>;

  /**
   * Creates a new persisted custom rule record.
   *
   * @param input - Validated creation payload
   * @returns Newly created custom rule record
   */
  create(input: CreateCustomRuleInput): Promise<CustomRuleRecordData>;

  /**
   * Updates an existing persisted custom rule record.
   *
   * @param input - Validated update payload
   * @returns Updated custom rule record
   */
  update(input: UpdateCustomRuleInput): Promise<CustomRuleRecordData>;

  /**
   * Deletes a custom rule record by its Snowflake ID.
   *
   * @param id - Record Snowflake ID to remove
   */
  delete(id: Snowflake): Promise<void>;
}
