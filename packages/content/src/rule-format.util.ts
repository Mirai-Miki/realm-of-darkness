/**
 * Framework-agnostic display formatters for rule kinds, dot ratings, costs,
 * dice pools, and sourcebook citations.
 *
 * Shared across `@realm/content`, `apps/codex`, `apps/api`, and `apps/discord`
 * so mechanical labels stay consistent without per-frontend duplication.
 *
 * @packageDocumentation
 */

import { RuleKind, V5CostKind } from "@realm/common";
import type {
  DicePoolSpecData,
  SourceCitation,
  V5CostData,
} from "@realm/common";

/** Human-readable display labels for each supported `RuleKind`. */
const RULE_KIND_LABELS: Readonly<Record<RuleKind, string>> = {
  [RuleKind.Wod5Attribute]: "Attribute",
  [RuleKind.Wod5Skill]: "Skill",
  [RuleKind.V5Clan]: "Clan",
  [RuleKind.V5Bane]: "Bane",
  [RuleKind.V5Compulsion]: "Compulsion",
  [RuleKind.V5Discipline]: "Discipline",
  [RuleKind.V5Power]: "Power",
  [RuleKind.V5Ritual]: "Ritual",
  [RuleKind.V5Ceremony]: "Ceremony",
  [RuleKind.V5Formula]: "Formula",
  [RuleKind.V5PredatorType]: "Predator Type",
  [RuleKind.V5Merit]: "Merit",
  [RuleKind.V5Flaw]: "Flaw",
  [RuleKind.V5Background]: "Background",
  [RuleKind.V5Loresheet]: "Loresheet",
  [RuleKind.V5LoresheetTier]: "Loresheet Tier",
  [RuleKind.RuleSystem]: "System Rule",
};

/**
 * Returns the canonical human-readable display label for a `RuleKind`.
 *
 * @param kind - Rule kind discriminator enum value
 * @returns Human-readable label (e.g. `"Attribute"`, `"Predator Type"`)
 */
export function getRuleKindLabel(kind: RuleKind): string {
  return RULE_KIND_LABELS[kind];
}

/**
 * Formats a dot rating (clamped to `0–10`) as solid Unicode bullet dots.
 *
 * @param count - Numeric dot rating
 * @returns Solid dot string such as `"•••"`
 */
export function formatRuleDots(count: number): string {
  const clamped = Math.max(0, Math.min(10, Math.floor(count)));
  return "•".repeat(clamped);
}

/**
 * Formats an array of valid dot ratings into a concise range label such as
 * `"1 dot"`, `"1–3 dots"`, or `"1, 3 dots"`.
 *
 * @param dots - Allowed dot values for a merit, flaw, or background
 * @returns Compact human-readable dot range string
 */
export function formatRuleDotRange(dots: readonly number[]): string {
  if (dots.length === 0) return "";
  const sorted = [...new Set(dots)].sort((a, b) => a - b);
  if (sorted.length === 1) {
    return `${sorted[0]} ${sorted[0] === 1 ? "dot" : "dots"}`;
  }
  const isContiguous = sorted.every(
    (value, index) => index === 0 || value === sorted[index - 1] + 1
  );
  if (isContiguous) {
    return `${sorted[0]}–${sorted[sorted.length - 1]} dots`;
  }
  return `${sorted.join(", ")} dots`;
}

/**
 * Formats a structured `V5CostData` payload into concise human-readable text.
 *
 * @param cost - Structured V5 activation cost payload
 * @returns Concise cost string (e.g. `"1 Rouse Check · Stain risk"`)
 */
export function formatV5Cost(cost: V5CostData): string {
  const parts: string[] = [];
  if (cost.kind === V5CostKind.Free) {
    parts.push("Free");
  } else if (cost.kind === V5CostKind.Rouse) {
    parts.push(
      `${cost.rouseChecks} ${cost.rouseChecks === 1 ? "Rouse Check" : "Rouse Checks"}`
    );
  } else if (cost.kind === V5CostKind.Variable) {
    parts.push(
      cost.rouseChecks ? `Variable (${cost.rouseChecks}+ Rouse)` : "Variable"
    );
  } else {
    parts.push(
      cost.rouseChecks ? `Special (${cost.rouseChecks} Rouse)` : "Special"
    );
  }
  if (cost.kind !== V5CostKind.Free) {
    if (cost.stainOnRouseFailure) parts.push("Stain risk");
    if (cost.willpower) parts.push(`${cost.willpower} Willpower`);
  }
  if (cost.note) parts.push(cost.note);
  return parts.join(" · ");
}

/**
 * Formats a structured `DicePoolSpecData` payload into display text.
 *
 * @param pool - Structured dice pool specification
 * @returns Human-readable dice pool string
 */
export function formatDicePool(pool: DicePoolSpecData): string {
  let text = pool.attacker.join(" + ");
  if (pool.defender && pool.defender.length > 0) {
    text += ` vs. ${pool.defender.join(" + ")}`;
  }
  if (pool.difficulty !== undefined) text += ` (Difficulty ${pool.difficulty})`;
  if (pool.note) text += ` — ${pool.note}`;
  return text;
}

/**
 * Formats a `SourceCitation` into a concise printed book reference string.
 *
 * @param source - Printed sourcebook citation
 * @returns Formatted citation string (e.g. `"Core Book, pp. 90–93"`)
 */
export function formatSourceCitation(source: SourceCitation): string {
  const pageSpan =
    source.pageEnd !== undefined && source.pageEnd !== source.page
      ? `pp. ${source.page}–${source.pageEnd}`
      : `p. ${source.page}`;
  return `${source.book}, ${pageSpan}${source.note ? ` (${source.note})` : ""}`;
}

/**
 * Converts a kebab-case or snake_case identifier into Title Case.
 *
 * @param raw - Raw identifier string
 * @returns Human-readable Title Case label
 */
export function formatRuleLabel(raw: string): string {
  return raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
