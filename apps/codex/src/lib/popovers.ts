/**
 * Build-time popover sharding and HTML projection helpers for `apps/codex`.
 *
 * Groups validated `RulePopoverPayload` DTOs into compact entity-kind shards
 * (`/popovers/<prefix>/<bucket>.json`) and pre-renders safe HTML for each
 * popover body with nested popover tagging disabled.
 *
 * @packageDocumentation
 */

import type {
  RulePopoverFact,
  RulePopoverMode,
  RulePopoverPayload,
  RuleSlug,
} from "@realm/common";
import { renderMarkdownToHtml } from "./markdown";
import { ruleSlugToPath } from "./rules";

/** Shard coordinate mapping a rule slug to `/popovers/<prefix>/<bucket>.json`. */
export interface CodexPopoverShard {
  /** Game or edition prefix (e.g. `"5th"`, `"v5"`). */
  prefix: string;
  /** Entity bucket name (e.g. `"attribute"`, `"discipline"`, `"overview"`). */
  bucket: string;
}

/** Compact serialized popover entry consumed by `apps/codex/src/scripts/rule-popover.ts`. */
export interface CodexPopoverEntry {
  /** Canonical rule slug. */
  slug: RuleSlug;
  /** Display title for the rule. */
  name: string;
  /** Canonical Codex route for opening the full page. */
  href: string;
  /** Human-readable `RuleKind` label. */
  kindLabel: string;
  /** Display mode (`"full"` or `"summary"`). */
  mode: RulePopoverMode;
  /** Compact metadata pills derived from typed frontmatter. */
  badges: string[];
  /** Key-value metadata rows derived from typed frontmatter. */
  facts: RulePopoverFact[];
  /** Pre-rendered, sanitized HTML body (zero `data-rule-slug` nested triggers). */
  bodyHtml: string;
  /** Primary printed sourcebook citation label. */
  sourceLabel: string;
  /** True when the preview omits deeper sections and links to the full page. */
  truncated: boolean;
}

/**
 * Maps any canonical `RuleSlug` to its static popover JSON shard coordinate.
 *
 * 2-segment category overview slugs share the `"overview"` bucket for their
 * prefix; 3- and 4-segment slugs bucket by their second segment (`entity`).
 *
 * @param slug - Canonical lowercase colon-separated rule slug
 * @returns Shard prefix and bucket coordinate
 */
export function ruleSlugToPopoverShard(slug: RuleSlug): CodexPopoverShard {
  const parts = slug.split(":");
  const prefix = parts[0] ?? "v5";
  const bucket = parts.length === 2 ? "overview" : (parts[1] ?? "rule");
  return { prefix, bucket };
}

/**
 * Converts a validated `RulePopoverPayload` into a Codex-ready serialized entry.
 *
 * @param payload - Unified rule popover payload from `@realm/content`
 * @returns Compact Codex popover entry with sanitized HTML body
 */
export function buildCodexPopoverEntry(
  payload: RulePopoverPayload
): CodexPopoverEntry {
  const { definition, preview } = payload;
  return {
    slug: definition.slug,
    name: definition.name,
    href: payload.canonicalPath ?? ruleSlugToPath(definition.slug),
    kindLabel: preview.kindLabel,
    mode: preview.mode,
    badges: preview.badges,
    facts: preview.facts,
    bodyHtml: renderMarkdownToHtml(preview.bodyMarkdown, {
      resolveRuleHref: (targetSlug) => ruleSlugToPath(targetSlug),
      // Prevent stacked nested popovers when hovering links inside an open popover.
      tagRuleLinks: false,
    }),
    sourceLabel: preview.sourceLabel,
    truncated: preview.truncated,
  };
}
