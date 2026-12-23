/**
 * Repository and `IEffectDefinitionProvider` adapter for custom homebrew
 * effect definitions persisted in PostgreSQL (`custom_effect_definitions`).
 *
 * @packageDocumentation
 */

import type { CustomEffectDefinitionDb } from "@realm/database";
import type {
  CreateCustomEffectInput,
  CustomEffectRecordData,
  EffectCatalogEntry,
  EffectCatalogFilter,
  EffectDefinitionData,
  EffectDefinitionRefData,
  EffectProviderLookupContext,
  ICustomEffectRepository,
  IEffectDefinitionProvider,
  Snowflake,
  UpdateCustomEffectInput,
} from "@realm/common";
import {
  CustomEffectRecordDataSchema,
  EffectDefinitionDataSchema,
  EffectSourceKind,
  RealmError,
  SnowflakeSchema,
  generateSnowflake,
} from "@realm/common";
import { and, eq, inArray } from "drizzle-orm";
import { customEffectDefinitions, db } from "@realm/database";

/**
 * Converts a raw `custom_effect_definitions` database row into a validated DTO.
 *
 * @param row - Database row returned by Drizzle
 * @returns Validated `CustomEffectRecordData`
 * @throws {RealmError} If the stored JSONB fails Zod validation
 */
export function toCustomEffectRecord(
  row: CustomEffectDefinitionDb
): CustomEffectRecordData {
  const parsed = CustomEffectRecordDataSchema.safeParse({
    id: row.id,
    slug: row.slug,
    scope: row.scope,
    chronicleId: row.chronicleId,
    creatorUserId: row.creatorUserId,
    splats: row.splats ?? null,
    definition: row.definition,
    createdAt: row.createdAt,
    lastUpdated: row.lastUpdated,
  });

  if (!parsed.success) {
    throw new RealmError("Custom effect definition record failed validation", {
      fields: {
        id: row.id,
        slug: row.slug,
        error: parsed.error.message,
      },
    });
  }

  return parsed.data;
}

/**
 * Drizzle ORM implementation of `ICustomEffectRepository`.
 */
export class CustomEffectRepository implements ICustomEffectRepository {
  /**
   * Finds a custom effect definition by Snowflake ID.
   */
  public async findById(id: Snowflake): Promise<CustomEffectRecordData | null> {
    const [row] = await db
      .select()
      .from(customEffectDefinitions)
      .where(eq(customEffectDefinitions.id, id))
      .limit(1);

    return row ? toCustomEffectRecord(row) : null;
  }

  /**
   * Finds a custom effect definition by slug, checking chronicle scope first then user scope.
   */
  public async findBySlug(
    slug: string,
    context: EffectProviderLookupContext = {}
  ): Promise<CustomEffectRecordData | null> {
    if (context.chronicleId) {
      const [chronicleRow] = await db
        .select()
        .from(customEffectDefinitions)
        .where(
          and(
            eq(customEffectDefinitions.slug, slug),
            eq(customEffectDefinitions.chronicleId, context.chronicleId)
          )
        )
        .limit(1);
      if (chronicleRow) {
        return toCustomEffectRecord(chronicleRow);
      }
    }

    if (context.userId) {
      const [userRow] = await db
        .select()
        .from(customEffectDefinitions)
        .where(
          and(
            eq(customEffectDefinitions.slug, slug),
            eq(customEffectDefinitions.creatorUserId, context.userId)
          )
        )
        .limit(1);
      if (userRow) {
        return toCustomEffectRecord(userRow);
      }
    }

    const [fallbackRow] = await db
      .select()
      .from(customEffectDefinitions)
      .where(eq(customEffectDefinitions.slug, slug))
      .limit(1);

    return fallbackRow ? toCustomEffectRecord(fallbackRow) : null;
  }

  /**
   * Finds all custom effect definitions belonging to a chronicle.
   */
  public async findByChronicle(
    chronicleId: Snowflake
  ): Promise<CustomEffectRecordData[]> {
    const rows = await db
      .select()
      .from(customEffectDefinitions)
      .where(eq(customEffectDefinitions.chronicleId, chronicleId));

    return rows.map(toCustomEffectRecord);
  }

  /**
   * Finds all custom effect definitions created by a user.
   */
  public async findByUser(
    userId: Snowflake
  ): Promise<CustomEffectRecordData[]> {
    const rows = await db
      .select()
      .from(customEffectDefinitions)
      .where(eq(customEffectDefinitions.creatorUserId, userId));

    return rows.map(toCustomEffectRecord);
  }

  /**
   * Batch-loads custom effect definitions matching any of the supplied Snowflake IDs.
   */
  public async findManyByIds(
    ids: readonly Snowflake[]
  ): Promise<CustomEffectRecordData[]> {
    if (ids.length === 0) {
      return [];
    }

    const rows = await db
      .select()
      .from(customEffectDefinitions)
      .where(inArray(customEffectDefinitions.id, [...ids]));

    return rows.map(toCustomEffectRecord);
  }

  /**
   * Creates a new custom effect definition record.
   */
  public async create(
    input: CreateCustomEffectInput
  ): Promise<CustomEffectRecordData> {
    const validatedDef = EffectDefinitionDataSchema.parse(input.definition);
    const id = input.id ?? generateSnowflake();

    const [inserted] = await db
      .insert(customEffectDefinitions)
      .values({
        id,
        slug: input.slug,
        scope: input.scope,
        chronicleId: input.chronicleId ?? null,
        creatorUserId: input.creatorUserId,
        splats: input.splats ?? null,
        definition: validatedDef,
      })
      .returning();

    if (!inserted) {
      throw new RealmError("Failed to insert custom effect definition", {
        fields: { id, slug: input.slug },
      });
    }

    return toCustomEffectRecord(inserted);
  }

  /**
   * Updates an existing custom effect definition record.
   */
  public async update(
    input: UpdateCustomEffectInput
  ): Promise<CustomEffectRecordData> {
    const updateValues: Partial<typeof customEffectDefinitions.$inferInsert> = {
      lastUpdated: new Date(),
    };

    if (input.slug !== undefined) {
      updateValues.slug = input.slug;
    }
    if (input.splats !== undefined) {
      updateValues.splats = input.splats;
    }
    if (input.definition !== undefined) {
      updateValues.definition = EffectDefinitionDataSchema.parse(
        input.definition
      );
    }

    const [updated] = await db
      .update(customEffectDefinitions)
      .set(updateValues)
      .where(eq(customEffectDefinitions.id, input.id))
      .returning();

    if (!updated) {
      throw new RealmError("Custom effect definition not found for update", {
        fields: { id: input.id },
      });
    }

    return toCustomEffectRecord(updated);
  }

  /**
   * Deletes a custom effect definition by Snowflake ID.
   */
  public async delete(id: Snowflake): Promise<void> {
    await db
      .delete(customEffectDefinitions)
      .where(eq(customEffectDefinitions.id, id));
  }
}

/**
 * Thin `IEffectDefinitionProvider` adapter resolving `{ source: "custom" }` references
 * from PostgreSQL via `ICustomEffectRepository`.
 */
export class DatabaseEffectDefinitionProvider implements IEffectDefinitionProvider {
  private readonly repository: ICustomEffectRepository;

  /**
   * Creates a database-backed effect definition provider.
   *
   * @param repository - Custom effect repository instance
   */
  constructor(repository?: ICustomEffectRepository) {
    this.repository = repository ?? new CustomEffectRepository();
  }

  /**
   * Resolves a custom effect definition by Snowflake ID or scoped slug.
   */
  public async getByRef(
    source: EffectSourceKind,
    refId: string,
    context?: EffectProviderLookupContext
  ): Promise<EffectDefinitionData | null> {
    if (source !== EffectSourceKind.Custom) {
      return null;
    }

    const isSnowflake = SnowflakeSchema.safeParse(refId).success;
    const record = isSnowflake
      ? await this.repository.findById(refId)
      : await this.repository.findBySlug(refId, context);

    return record?.definition ?? null;
  }

  /**
   * Batch-resolves custom effect definition references.
   */
  public async getManyByRefs(
    refs: readonly EffectDefinitionRefData[],
    context?: EffectProviderLookupContext
  ): Promise<Map<string, EffectDefinitionData>> {
    const result = new Map<string, EffectDefinitionData>();
    const customRefs = refs.filter((r) => r.source === EffectSourceKind.Custom);
    if (customRefs.length === 0) {
      return result;
    }

    const snowflakeIds = customRefs
      .map((r) => r.refId)
      .filter((id) => SnowflakeSchema.safeParse(id).success);

    if (snowflakeIds.length > 0) {
      const records = await this.repository.findManyByIds(snowflakeIds);
      for (const record of records) {
        result.set(
          `${EffectSourceKind.Custom}:${record.id}`,
          record.definition
        );
      }
    }

    const slugRefs = customRefs.filter(
      (r) => !SnowflakeSchema.safeParse(r.refId).success
    );
    for (const ref of slugRefs) {
      const record = await this.repository.findBySlug(ref.refId, context);
      if (record) {
        result.set(
          `${EffectSourceKind.Custom}:${ref.refId}`,
          record.definition
        );
      }
    }

    return result;
  }

  /**
   * Lists accessible custom effect definitions for the given chronicle/user filters.
   */
  public async listAvailable(
    filter: EffectCatalogFilter = {}
  ): Promise<EffectCatalogEntry[]> {
    const seenIds = new Set<string>();
    const records: CustomEffectRecordData[] = [];

    if (filter.chronicleId) {
      const chronicleRecords = await this.repository.findByChronicle(
        filter.chronicleId
      );
      for (const rec of chronicleRecords) {
        if (!seenIds.has(rec.id)) {
          seenIds.add(rec.id);
          records.push(rec);
        }
      }
    }

    if (filter.userId) {
      const userRecords = await this.repository.findByUser(filter.userId);
      for (const rec of userRecords) {
        if (!seenIds.has(rec.id)) {
          seenIds.add(rec.id);
          records.push(rec);
        }
      }
    }

    const needle = filter.search?.trim().toLowerCase();
    const entries: EffectCatalogEntry[] = [];

    for (const record of records) {
      if (
        filter.splat &&
        record.splats &&
        record.splats.length > 0 &&
        !record.splats.includes(filter.splat)
      ) {
        continue;
      }
      if (filter.category && record.definition.category !== filter.category) {
        continue;
      }
      if (needle) {
        const hay =
          `${record.slug} ${record.definition.name} ${record.definition.description}`.toLowerCase();
        if (!hay.includes(needle)) {
          continue;
        }
      }
      entries.push({
        source: EffectSourceKind.Custom,
        refId: record.id,
        definition: record.definition,
      });
    }

    return entries;
  }
}
