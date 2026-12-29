/**
 * Source-agnostic primitive contracts for structured tabletop rule definitions.
 *
 * Shared across static rule catalogs, database-backed homebrew records,
 * domain services, API payloads, and client interfaces.
 *
 * @packageDocumentation
 */

import { z } from "zod";
import { SplatSchema } from "../character/character.definitions";
import { GameEditionSchema } from "../chronicle.definitions";
import {
  EffectAttachmentDataSchema,
  EffectDefinitionDataSchema,
} from "../effects/effect-definition.definitions";

/**
 * Canonical pattern for lowercase, colon-separated, kebab-case rule slugs.
 * Supports 2-segment category overviews (`v5:clans`, `5th:attributes`),
 * 3-segment entities (`v5:clan:toreador`), and 4-segment scoped leaves
 * (`v5:power:celerity:fleetness`).
 */
// Supports 2-segment category overviews (`v5:clans`, `5th:attributes`),
// 3-segment entities (`v5:clan:toreador`), and 4-segment scoped leaves (`v5:power:celerity:fleetness`).
const RULE_SLUG_REGEX = /^[a-z0-9]+:[a-z0-9-]+(?::[a-z0-9-]+){0,2}$/;

/**
 * Zod schema validating canonical rule slugs.
 */
export const RuleSlugSchema = z
  .string()
  .regex(
    RULE_SLUG_REGEX,
    "Rule slug must match lowercase colon-separated kebab-case format (2 to 4 segments)"
  );

/**
 * Inferred TypeScript type for a validated canonical rule slug.
 */
export type RuleSlug = z.infer<typeof RuleSlugSchema>;

/**
 * Discriminator enum identifying every supported structured rule kind.
 */
export const RuleKind = {
  Wod5Attribute: "5th:attribute",
  Wod5Skill: "5th:skill",
  V5Clan: "v5:clan",
  V5Bane: "v5:bane",
  V5Compulsion: "v5:compulsion",
  V5Discipline: "v5:discipline",
  V5Power: "v5:power",
  V5Ritual: "v5:ritual",
  V5Ceremony: "v5:ceremony",
  V5Formula: "v5:formula",
  V5PredatorType: "v5:predator-type",
  V5Merit: "v5:merit",
  V5Flaw: "v5:flaw",
  V5Background: "v5:background",
  V5Loresheet: "v5:loresheet",
  V5LoresheetTier: "v5:loresheet-tier",
  RuleSystem: "rule:system",
} as const;

/**
 * Zod schema validating supported rule kind discriminators.
 */
export const RuleKindSchema = z.enum(RuleKind);

/**
 * Inferred TypeScript type for supported rule kind discriminators.
 */
export type RuleKind = z.infer<typeof RuleKindSchema>;

/**
 * Origin classification distinguishing official reference rules from homebrew records.
 */
export const RuleOriginKind = {
  Official: "official",
  Custom: "custom",
} as const;

/**
 * Zod schema validating rule origin classifications.
 */
export const RuleOriginKindSchema = z.enum(RuleOriginKind);

/**
 * Inferred TypeScript type for rule origin classifications.
 */
export type RuleOriginKind = z.infer<typeof RuleOriginKindSchema>;

/**
 * Printed sourcebook citation referencing an authoritative page or page span.
 */
export const SourceCitationSchema = z
  .strictObject({
    book: z.string().min(1).max(160),
    page: z.int().positive(),
    pageEnd: z.int().positive().optional(),
    note: z.string().min(1).max(300).optional(),
  })
  .refine((data) => data.pageEnd === undefined || data.pageEnd >= data.page, {
    message: "Source citation pageEnd must be greater than or equal to page",
    path: ["pageEnd"],
  });

/**
 * Inferred TypeScript type for a printed sourcebook citation.
 */
export type SourceCitation = z.infer<typeof SourceCitationSchema>;

/**
 * Revision note capturing errata or reprint adjustments applied to a rule definition.
 */
export const ErrataNoteSchema = z.strictObject({
  source: z.string().min(1).max(160),
  date: z.string().min(1).max(64).optional(),
  page: z.int().positive().optional(),
  summary: z.string().min(1).max(500),
});

/**
 * Inferred TypeScript type for an errata revision note.
 */
export type ErrataNote = z.infer<typeof ErrataNoteSchema>;

/**
 * Canonical narrative and mechanical duration categories for tabletop rules.
 */
export const RuleDurationKind = {
  Instant: "instant",
  Turn: "turn",
  Scene: "scene",
  Night: "night",
  Session: "session",
  Story: "story",
  Permanent: "permanent",
  Concentration: "concentration",
  Special: "special",
} as const;

/**
 * Zod schema validating rule duration categories.
 */
export const RuleDurationKindSchema = z.enum(RuleDurationKind);

/**
 * Inferred TypeScript type for rule duration categories.
 */
export type RuleDurationKind = z.infer<typeof RuleDurationKindSchema>;

/**
 * Structured label schema reused across every duration union variant so all
 * branches stay strictly typed and reject unknown keys.
 */
const durationLabelSchema = z.string().min(1).max(160);

/**
 * Discriminated union describing a rule's displayed duration classification and label.
 */
export const RuleDurationDataSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal(RuleDurationKind.Instant),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Turn),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Scene),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Night),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Session),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Story),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Permanent),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Concentration),
    label: durationLabelSchema,
  }),
  z.strictObject({
    kind: z.literal(RuleDurationKind.Special),
    label: durationLabelSchema,
  }),
]);

/**
 * Inferred TypeScript type for structured rule duration data.
 */
export type RuleDurationData = z.infer<typeof RuleDurationDataSchema>;

/**
 * Shared strict base fields composed into every variant of the rule definition union.
 */
export const baseRuleDefinitionFields = {
  slug: RuleSlugSchema,
  name: z.string().min(1).max(160),
  summary: z.string().min(1).max(500),
  edition: GameEditionSchema,
  splats: z.array(SplatSchema).min(1),
  tags: z.array(z.string().min(1)).default([]),
  sources: z.array(SourceCitationSchema).min(1),
  errata: z.array(ErrataNoteSchema).optional(),
  effects: z.array(EffectDefinitionDataSchema).default([]),
  effectAttachments: z.array(EffectAttachmentDataSchema).default([]),
} as const;
