import type { InferSelectModel } from "drizzle-orm";
import type { z } from "zod";
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-zod";
import {
  CustomEffectScope,
  CustomEffectScopeSchema,
  EffectDefinitionDataSchema,
  SnowflakeSchema,
  type Splat,
} from "@realm/common";
import { snowflake } from "../schema.types";
import { chronicles } from "./chronicles";
import { users } from "./users";

const scopeValues = Object.values(CustomEffectScope) as [string, ...string[]];

/**
 * Ownership scope enum for custom homebrew effect definitions.
 */
export const customEffectScope = pgEnum("custom_effect_scope", scopeValues);

/**
 * Custom homebrew effect definitions table.
 *
 * Stores reusable user- and chronicle-scoped `EffectDefinitionData` templates
 * validated by Zod at repository boundaries. Official static definitions remain
 * in `@realm/content`.
 */
export const customEffectDefinitions = pgTable(
  "custom_effect_definitions",
  {
    id: snowflake().primaryKey(),
    slug: varchar({ length: 160 }).notNull(),
    scope: customEffectScope()
      .$type<CustomEffectScope>()
      .notNull()
      .default(CustomEffectScope.Chronicle),
    chronicleId: snowflake().references(() => chronicles.id, {
      onDelete: "cascade",
    }),
    creatorUserId: snowflake()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    splats: jsonb().$type<Splat[] | null>(),
    /** Validated EffectDefinitionData JSONB payload */
    definition: jsonb().notNull(),
    createdAt: timestamp().defaultNow().notNull(),
    lastUpdated: timestamp().defaultNow().notNull(),
  },
  (table) => [
    index("custom_effects_chronicle_idx").on(table.chronicleId),
    index("custom_effects_creator_idx").on(table.creatorUserId),
    index("custom_effects_slug_idx").on(table.slug),
    uniqueIndex("custom_effects_chronicle_slug_uidx")
      .on(table.chronicleId, table.slug)
      .where(sql`${table.chronicleId} IS NOT NULL`),
  ]
);

/**
 * Drizzle relational mappings for `custom_effect_definitions`.
 */
export const customEffectDefinitionsRelations = relations(
  customEffectDefinitions,
  ({ one }) => ({
    chronicle: one(chronicles, {
      fields: [customEffectDefinitions.chronicleId],
      references: [chronicles.id],
    }),
    creator: one(users, {
      fields: [customEffectDefinitions.creatorUserId],
      references: [users.id],
    }),
  })
);

export type CustomEffectDefinitionDb = InferSelectModel<
  typeof customEffectDefinitions
>;

/**
 * Zod schema for selecting custom effect definition records from PostgreSQL.
 */
export const selectCustomEffectSchema = createSelectSchema(
  customEffectDefinitions,
  {
    id: SnowflakeSchema,
    scope: CustomEffectScopeSchema,
    chronicleId: SnowflakeSchema.nullable(),
    creatorUserId: SnowflakeSchema,
    definition: EffectDefinitionDataSchema,
  }
);

/**
 * Zod schema for inserting new custom effect definition records into PostgreSQL.
 */
export const insertCustomEffectSchema = createInsertSchema(
  customEffectDefinitions,
  {
    id: SnowflakeSchema,
    scope: CustomEffectScopeSchema,
    chronicleId: SnowflakeSchema.nullable(),
    creatorUserId: SnowflakeSchema,
    definition: EffectDefinitionDataSchema,
  }
);

/**
 * Zod schema for updating custom effect definition records in PostgreSQL.
 */
export const updateCustomEffectSchema = createUpdateSchema(
  customEffectDefinitions,
  {
    id: SnowflakeSchema,
    scope: CustomEffectScopeSchema,
    chronicleId: SnowflakeSchema.nullable(),
    creatorUserId: SnowflakeSchema,
    definition: EffectDefinitionDataSchema,
  }
);

export type SelectCustomEffectData = z.infer<typeof selectCustomEffectSchema>;
export type InsertCustomEffectData = z.infer<typeof insertCustomEffectSchema>;
export type UpdateCustomEffectData = z.infer<typeof updateCustomEffectSchema>;
