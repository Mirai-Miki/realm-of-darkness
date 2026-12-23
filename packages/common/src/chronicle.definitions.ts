/**
 * Chronicle entity definitions.
 * Defines the Chronicle DTO, Zod schemas, and repository interface.
 *
 * @packageDocumentation
 */
import { z } from "zod";
import type { Snowflake } from "./primitives";
import {
  SnowflakeSchema,
  DiscordCdnUrlOrEmptySchema,
  GuildNameConstraints,
} from "./primitives";

// ============================================================================
// Chronicle Field Schemas
// ============================================================================

/**
 * Supported game editions for a chronicle.
 */
export const GameEdition = {
  Fifth: "5th",
  Twentieth: "20th",
  Cod: "cod",
} as const;

/**
 * Zod schema for validating supported game editions.
 */
export const GameEditionSchema = z.enum(GameEdition);

/**
 * Inferred TypeScript type for game editions.
 */
export type GameEdition = z.infer<typeof GameEditionSchema>;

/**
 * Supported default game lines for a chronicle.
 * Includes all 5th Edition, 20th Anniversary Edition, and Chronicles of Darkness game lines.
 */
export const ChronicleGame = {
  // 5th Edition
  Vampire5th: "vampire5th",
  Werewolf5th: "werewolf5th",
  Hunter5th: "hunter5th",
  Human5th: "human5th",
  Ghoul5th: "ghoul5th",

  // 20th Anniversary Edition
  Vampire20th: "vampire20th",
  Werewolf20th: "werewolf20th",
  Mage20th: "mage20th",
  Changeling20th: "changeling20th",
  Demon20th: "demon20th",
  Wraith20th: "wraith20th",
  Human20th: "human20th",
  Ghoul20th: "ghoul20th",

  // Chronicles of Darkness
  Cod: "cod",
} as const;

/**
 * Zod schema for validating supported chronicle game lines.
 */
export const ChronicleGameSchema = z.enum(ChronicleGame);

/**
 * Inferred TypeScript type for chronicle game lines.
 */
export type ChronicleGame = z.infer<typeof ChronicleGameSchema>;

/**
 * Supported dice roller engine types across the platform.
 */
export const DiceRollerType = {
  V5: "v5",
  W5: "w5",
  H5: "h5",
  Wod20: "wod20",
  Cod: "cod",
  General: "general",
} as const;

/**
 * Zod schema for validating dice roller engine types.
 */
export const DiceRollerTypeSchema = z.enum(DiceRollerType);

/**
 * Inferred TypeScript type for dice roller engine types.
 */
export type DiceRollerType = z.infer<typeof DiceRollerTypeSchema>;

/**
 * Resolves the appropriate `DiceRollerType` for a given `ChronicleGame` or character `Splat`.
 *
 * @param game - The chronicle game line or character splat
 * @returns The matching `DiceRollerType`
 *
 * @example
 * ```typescript
 * const roller = resolveDiceRollerFromGame(ChronicleGame.Werewolf5th); // "w5"
 * ```
 */
export function resolveDiceRollerFromGame(game: ChronicleGame): DiceRollerType {
  switch (game) {
    case ChronicleGame.Vampire5th:
    case ChronicleGame.Human5th:
    case ChronicleGame.Ghoul5th:
      return DiceRollerType.V5;
    case ChronicleGame.Werewolf5th:
      return DiceRollerType.W5;
    case ChronicleGame.Hunter5th:
      return DiceRollerType.H5;
    case ChronicleGame.Cod:
      return DiceRollerType.Cod;
    case ChronicleGame.Vampire20th:
    case ChronicleGame.Werewolf20th:
    case ChronicleGame.Mage20th:
    case ChronicleGame.Changeling20th:
    case ChronicleGame.Demon20th:
    case ChronicleGame.Wraith20th:
    case ChronicleGame.Human20th:
    case ChronicleGame.Ghoul20th:
      return DiceRollerType.Wod20;
  }
}

/**
 * Chronicle name with length constraints.
 */
export const ChronicleNameSchema = z
  .string()
  .min(GuildNameConstraints.MinLength)
  .max(GuildNameConstraints.MaxLength);

/**
 * Chronicle icon URL from Discord CDN.
 */
export const ChronicleIconUrlSchema = DiscordCdnUrlOrEmptySchema;

// ============================================================================
// Chronicle DTOs
// ============================================================================

/**
 * Chronicle entity DTO.
 *
 * Represents the full data structure of a Chronicle (game session) configuration.
 */
export const ChronicleDataSchema = z.object({
  id: SnowflakeSchema,
  name: ChronicleNameSchema,
  iconUrl: ChronicleIconUrlSchema,
  defaultGame: ChronicleGameSchema.default(ChronicleGame.Vampire5th),
  storytellerRoleIds: z.array(SnowflakeSchema).default([]),
  createdAt: z.date(),
  lastUpdated: z.date(),
});
export type ChronicleData = z.infer<typeof ChronicleDataSchema>;

/**
 * Input Data for creating & updating a chronicle.
 *
 * Used by the Chronicle repository for persistence operations.
 */
export const ChronicleRepositoryInputSchema = z.object({
  id: SnowflakeSchema,
  name: ChronicleNameSchema,
  iconUrl: ChronicleIconUrlSchema.optional(),
  defaultGame: ChronicleGameSchema.optional(),
  storytellerRoleIds: z.array(SnowflakeSchema).optional(),
});
export type ChronicleRepositoryInput = z.infer<
  typeof ChronicleRepositoryInputSchema
>;

export const CreateChronicleInputSchema = ChronicleRepositoryInputSchema.omit({
  id: true,
});
export type CreateChronicleInput = z.infer<typeof CreateChronicleInputSchema>;

// ============================================================================
// Chronicle Repository Interface
// ============================================================================

/**
 * Repository interface for Chronicle entity persistence.
 *
 * Defines the contract for Chronicle data access operations.
 */
export interface IChronicleRepository {
  /**
   * Find a chronicle by its snowflake ID.
   *
   * @param id - Chronicle snowflake ID
   * @returns Chronicle data if found, null otherwise
   */
  findById(id: Snowflake): Promise<ChronicleData | null>;

  /**
   * Find all chronicle IDs.
   *
   * @returns Array of all chronicle IDs
   */
  findAllIds(): Promise<Snowflake[]>;

  /**
   * Find multiple chronicles by their snowflake IDs.
   *
   * @param ids - Array of Chronicle snowflake IDs
   * @returns Array of found chronicles
   */
  findManyByIds(ids: Snowflake[]): Promise<ChronicleData[]>;

  /**
   * Create a new chronicle.
   *
   * @param input - Chronicle input data (without timestamps and id)
   * @returns Created chronicle data
   */
  create(input: CreateChronicleInput): Promise<ChronicleData>;

  /**
   * Update an existing chronicle.
   *
   * @param input - Chronicle update input (id required, other fields optional)
   * @param options - Update options
   * @param options.ignoreNotFound - If true, returns null instead of throwing when chronicle doesn't exist
   * @returns Updated chronicle data
   */
  update(input: ChronicleRepositoryInput): Promise<ChronicleData>;
  update(
    input: ChronicleRepositoryInput,
    options: { ignoreNotFound: true }
  ): Promise<ChronicleData | null>;

  /**
   * Upsert a chronicle.
   * If chronicle exists: updates name and iconUrl.
   * If chronicle doesn't exist: creates new chronicle.
   *
   * @param input - Chronicle data to upsert
   * @returns Upserted chronicle data
   */
  upsert(input: ChronicleRepositoryInput): Promise<ChronicleData>;

  /**
   * Delete a chronicle by ID.
   *
   * @param id - Chronicle snowflake ID
   */
  delete(id: Snowflake): Promise<void>;

  /**
   * Check if a chronicle exists by ID.
   *
   * @param id - Chronicle snowflake ID
   * @returns True if chronicle exists
   */
  exists(id: Snowflake): Promise<boolean>;
}
