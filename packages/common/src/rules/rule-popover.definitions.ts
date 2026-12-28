/**
 * Transfer schemas for rule lookup popovers, catalog listings, and persisted
 * custom homebrew rule records.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { SplatSchema } from "../character/character.definitions";
import { GameEditionSchema } from "../chronicle.definitions";
import { CustomEffectScopeSchema } from "../effects/effect-enums.definitions";
import { SnowflakeSchema } from "../primitives";
import { RuleDefinitionDataSchema } from "./rule-definition.union";
import {
  RuleKindSchema,
  RuleOriginKindSchema,
  RuleSlugSchema,
  SourceCitationSchema,
} from "./rule-primitives.definitions";

/**
 * Lightweight summary DTO returned by rule catalog and search endpoints.
 */
export const RuleCatalogSummarySchema = z.strictObject({
  slug: RuleSlugSchema,
  kind: RuleKindSchema,
  origin: RuleOriginKindSchema,
  name: z.string().min(1).max(160),
  summary: z.string().min(1).max(500),
  edition: GameEditionSchema,
  splats: z.array(SplatSchema).min(1),
  tags: z.array(z.string().min(1)).default([]),
  sources: z.array(SourceCitationSchema).min(1),
  canonicalPath: z.string().min(1).max(300).optional(),
});

/**
 * Inferred TypeScript type for a rule catalog summary DTO.
 */
export type RuleCatalogSummary = z.infer<typeof RuleCatalogSummarySchema>;

/**
 * Atomic popover payload delivered to interactive clients when inspecting a rule.
 */
export const RulePopoverPayloadSchema = z.strictObject({
  origin: RuleOriginKindSchema,
  definition: RuleDefinitionDataSchema,
  bodyMarkdown: z.string().default(""),
  canonicalPath: z.string().min(1).max(300).optional(),
  relatedSlugs: z.array(RuleSlugSchema).default([]),
});

/**
 * Inferred TypeScript type for a rule popover payload DTO.
 */
export type RulePopoverPayload = z.infer<typeof RulePopoverPayloadSchema>;

/**
 * Persisted custom homebrew rule definition record stored in PostgreSQL.
 *
 * Reuses `CustomEffectScopeSchema` (`chronicle` | `user`) so ownership scope
 * semantics remain defined in one shared enum across custom definitions.
 */
export const CustomRuleRecordDataSchema = z
  .strictObject({
    id: SnowflakeSchema,
    slug: RuleSlugSchema,
    kind: RuleKindSchema,
    edition: GameEditionSchema,
    scope: CustomEffectScopeSchema,
    chronicleId: SnowflakeSchema.nullable().default(null),
    creatorUserId: SnowflakeSchema,
    splats: z.array(SplatSchema).min(1),
    data: RuleDefinitionDataSchema,
    bodyMarkdown: z.string().default(""),
    createdAt: z.date().default(() => new Date()),
    lastUpdated: z.date().default(() => new Date()),
  })
  .refine((record) => record.data.slug === record.slug, {
    message: "Custom rule record slug must match data.slug",
    path: ["data", "slug"],
  })
  .refine((record) => record.data.kind === record.kind, {
    message: "Custom rule record kind must match data.kind",
    path: ["data", "kind"],
  })
  .refine((record) => record.data.edition === record.edition, {
    message: "Custom rule record edition must match data.edition",
    path: ["data", "edition"],
  });

/**
 * Inferred TypeScript type for a persisted custom rule definition record DTO.
 */
export type CustomRuleRecordData = z.infer<typeof CustomRuleRecordDataSchema>;
