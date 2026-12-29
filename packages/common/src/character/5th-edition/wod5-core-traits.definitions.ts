/**
 * Shared 5th Edition core trait (Attribute and Skill) rule mechanics schemas.
 *
 * Attributes and Skills are edition-shared across V5, W5, and H5, matching
 * `Wod5AttributesDataSchema` (9) and `Wod5SkillsDataSchema` (27).
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { Character5thConstraints } from "./character-5th.definitions";

/**
 * Trait category grouping shared across 5th Edition Attributes and Skills.
 */
export const Wod5TraitCategory = {
  Physical: "physical",
  Social: "social",
  Mental: "mental",
} as const;

/**
 * Zod schema validating a 5th Edition trait category.
 */
export const Wod5TraitCategorySchema = z.enum(Wod5TraitCategory);

/**
 * Inferred TypeScript type for a 5th Edition trait category.
 */
export type Wod5TraitCategory = z.infer<typeof Wod5TraitCategorySchema>;

/**
 * Strict descriptor for a single dot rating entry (1–5) on a 5th Edition trait.
 */
export const Wod5TraitRatingDataSchema = z.strictObject({
  dots: z
    .int()
    .min(Character5thConstraints.Attribute.Min)
    .max(Character5thConstraints.Attribute.Max),
  description: z.string().min(1).max(300),
});

/**
 * Inferred TypeScript type for a single 5th Edition trait dot rating entry.
 */
export type Wod5TraitRatingData = z.infer<typeof Wod5TraitRatingDataSchema>;

/**
 * Strict mechanics payload for an edition-shared 5th Edition Attribute rule.
 */
export const Wod5AttributeMechanicsDataSchema = z.strictObject({
  category: Wod5TraitCategorySchema,
  derivedTracker: z.string().min(1).max(80).optional(),
  ratings: z
    .array(Wod5TraitRatingDataSchema)
    .length(Character5thConstraints.Attribute.Max),
});

/**
 * Inferred TypeScript type for 5th Edition Attribute rule mechanics data.
 */
export type Wod5AttributeMechanicsData = z.infer<
  typeof Wod5AttributeMechanicsDataSchema
>;

/**
 * Strict mechanics payload for an edition-shared 5th Edition Skill rule.
 */
export const Wod5SkillMechanicsDataSchema = z.strictObject({
  category: Wod5TraitCategorySchema,
  requiresSpecialty: z.boolean().default(false),
  exampleSpecialties: z.array(z.string().min(1).max(80)).default([]),
  ratings: z
    .array(Wod5TraitRatingDataSchema)
    .length(Character5thConstraints.Skill.Max),
});

/**
 * Inferred TypeScript type for 5th Edition Skill rule mechanics data.
 */
export type Wod5SkillMechanicsData = z.infer<
  typeof Wod5SkillMechanicsDataSchema
>;
