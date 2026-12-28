/**
 * Builds atomic `RulePopoverPayload` DTOs for interactive UI consumers
 * (web hover popovers, API endpoints, and Discord reference lookups).
 *
 * @packageDocumentation
 */

import { RuleOriginKind, RulePopoverPayloadSchema } from "@realm/common";
import type {
  RuleDefinitionEntry,
  RulePopoverPayload,
  RuleSlug,
} from "@realm/common";

/**
 * Extracts all canonical rule slugs directly referenced by a `RuleDefinitionData`
 * mechanics block without re-parsing the Markdown body.
 */
function extractSlugsFromDefinition(
  definition: RuleDefinitionEntry["definition"]
): RuleSlug[] {
  const slugs = new Set<RuleSlug>();
  const { mechanics, slug: selfSlug } = definition;

  if ("disciplines" in mechanics) {
    for (const s of mechanics.disciplines) slugs.add(s);
  }
  if ("discipline" in mechanics) {
    slugs.add(mechanics.discipline);
  }
  if ("disciplineChoices" in mechanics) {
    for (const s of mechanics.disciplineChoices) slugs.add(s);
  }
  if ("primaryBane" in mechanics && mechanics.primaryBane) {
    slugs.add(mechanics.primaryBane);
  }
  if ("variantBanes" in mechanics) {
    for (const s of mechanics.variantBanes) slugs.add(s);
  }
  if ("compulsion" in mechanics && mechanics.compulsion) {
    slugs.add(mechanics.compulsion);
  }
  if ("clan" in mechanics && mechanics.clan) {
    slugs.add(mechanics.clan);
  }
  if ("clans" in mechanics) {
    for (const s of mechanics.clans) slugs.add(s);
  }
  if ("amalgam" in mechanics && mechanics.amalgam) {
    slugs.add(mechanics.amalgam.discipline);
  }
  if ("prerequisites" in mechanics) {
    for (const s of mechanics.prerequisites) slugs.add(s);
  }
  if ("prerequisitePower" in mechanics) {
    slugs.add(mechanics.prerequisitePower);
  }
  if ("counterfeitPower" in mechanics && mechanics.counterfeitPower) {
    slugs.add(mechanics.counterfeitPower);
  }
  if ("grantsAdvantages" in mechanics) {
    for (const g of mechanics.grantsAdvantages) slugs.add(g.slug);
  }
  if ("grantsFlaws" in mechanics) {
    for (const g of mechanics.grantsFlaws) slugs.add(g.slug);
  }
  if ("mutuallyExclusiveWith" in mechanics) {
    for (const s of mechanics.mutuallyExclusiveWith) slugs.add(s);
  }
  if ("loresheet" in mechanics) {
    slugs.add(mechanics.loresheet);
  }
  if ("tiers" in mechanics) {
    for (const s of mechanics.tiers) slugs.add(s);
  }
  if ("relatedRules" in mechanics) {
    for (const s of mechanics.relatedRules) slugs.add(s);
  }

  slugs.delete(selfSlug);
  return Array.from(slugs);
}

/**
 * Constructs a validated `RulePopoverPayload` from a resolved `RuleDefinitionEntry`.
 *
 * @param entry - Resolved rule definition entry (official or custom)
 * @param relatedSlugs - Optional explicit related slugs (defaults to slugs extracted from mechanics)
 * @returns Strictly validated `RulePopoverPayload`
 */
export function buildRulePopover(
  entry: RuleDefinitionEntry,
  relatedSlugs?: readonly RuleSlug[]
): RulePopoverPayload {
  const uniqueRelated = new Set<RuleSlug>(
    relatedSlugs ?? extractSlugsFromDefinition(entry.definition)
  );
  uniqueRelated.delete(entry.definition.slug);

  const payload = {
    origin: entry.origin ?? RuleOriginKind.Official,
    definition: entry.definition,
    bodyMarkdown: entry.bodyMarkdown,
    ...(entry.canonicalPath !== undefined
      ? { canonicalPath: entry.canonicalPath }
      : {}),
    relatedSlugs: Array.from(uniqueRelated),
  };

  return RulePopoverPayloadSchema.parse(payload);
}
