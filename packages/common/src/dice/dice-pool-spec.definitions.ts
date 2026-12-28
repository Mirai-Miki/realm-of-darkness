/**
 * Source-agnostic dice pool specification schema.
 *
 * Defines structured attacker/defender trait pools, optional difficulty, and
 * roll notes shared across rules definitions, character sheets, and dice tools.
 *
 * @packageDocumentation
 */

import { z } from "zod";

/**
 * Strict schema describing a single tabletop dice pool formula.
 *
 * Uses `z.strictObject` so unrecognized or typoed keys fail validation
 * immediately across static rule definitions and custom records.
 */
export const DicePoolSpecDataSchema = z.strictObject({
  attacker: z.array(z.string().min(1).max(80)).min(1),
  defender: z.array(z.string().min(1).max(80)).optional(),
  difficulty: z.int().min(1).max(20).optional(),
  note: z.string().max(300).optional(),
});

/**
 * Inferred TypeScript type for a dice pool specification DTO.
 */
export type DicePoolSpecData = z.infer<typeof DicePoolSpecDataSchema>;
