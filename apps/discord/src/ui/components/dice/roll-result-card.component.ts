import {
  CardComponent,
  DividerComponent,
  SectionComponent,
  TextBlockComponent,
} from "../common";
import type {
  ActionRowBuilder,
  MessageActionRowComponentBuilder,
} from "discord.js";
import type { UIComponent, UIFragment } from "../../engine";

/**
 * Props for `RollResultCardComponent`.
 */
export interface RollResultCardProps {
  /**
   * Standalone dice emojis tray string.
   * MUST contain ONLY custom application dice emojis separated by spaces with ZERO text
   * or labels so Discord renders them at full jumbo size (~48px).
   */
  diceTray: string;
  /** RGB integer accent color for the Card container (e.g. from `getOutcomeAccentColor`) */
  accentColor: number;
  /** Header title line (e.g. `Pool 7 | Hunger 2 | Difficulty 3`) */
  title: string;
  /** Subtitle line with character name and rolling user (e.g. `Lucian Cross • Rolled by @Miki`) */
  authorLine?: string;
  /** Optional thumbnail URL (character avatar or user display avatar) */
  thumbnailUrl?: string;
  /** Optional URL links (e.g. `[Website](https://realmofdarkness.app/) • [Codex](https://v5.realmofdarkness.app/)`) */
  urls?: string;
  /** Trait breakdown line (e.g. `Strength (3) + Brawl (4) • Specialty: Claws`) */
  poolBreakdown?: string;
  /** Target roll difficulty / DC (e.g. 2) */
  difficulty?: number;
  /** Raw rolled dice values breakdown (e.g. `Dice: [10, 8, 7, 4, 2] [10, 1]`) */
  diceBreakdown?: string;
  /** Rerolled dice differential breakdown (e.g. `Rerolled: [4, 2] ➔ [8, 10]`) */
  rerollDiff?: string;
  /** Warning message if hunger/rage dice were rerolled */
  hungerWarning?: string;
  /** Optional secondary checks or side effects (e.g. Rouse check, Blood Surge, Willpower reroll) */
  specialEffects?: string[];
  /** Optional user notes or comment */
  notes?: string;
  /** Optional interactive button row placed inside the Card container (e.g. Willpower Reroll button) */
  actionRow?:
    | ActionRowBuilder<MessageActionRowComponentBuilder>
    | ActionRowBuilder<MessageActionRowComponentBuilder>[]
    | UIFragment;
  /** Primary outcome summary text (e.g. `Rolled: 5 Sux vs Diff 3 (Margin +2)\n**Messy Critical**`) */
  resultSummary: string;
  /** Optional outcome image URL thumbnail (e.g. skull for messy/bestial/failures) */
  outcomeImageUrl?: string;
}

/**
 * Formats a tabletop roll outcome type into clean, properly-spaced Title Case.
 * E.g. "messyCritical" / "MESSY_CRITICAL" -> "Messy Critical", "bestialFailure" -> "Bestial Failure"
 *
 * @param resultType - Raw outcome string identifier
 * @returns Cleanly capitalized title text
 */
export function formatOutcomeText(resultType?: string): string {
  if (!resultType) return "Unknown";

  const knownMap: Record<string, string> = {
    messycritical: "Messy Critical",
    messy_critical: "Messy Critical",
    bestialfailure: "Bestial Failure",
    bestial_failure: "Bestial Failure",
    brutalfailure: "Brutal Failure",
    brutal_failure: "Brutal Failure",
    ragecritical: "Rage Critical",
    rage_critical: "Rage Critical",
    totalfailure: "Total Failure",
    total_failure: "Total Failure",
    critical: "Critical Success",
    criticalsuccess: "Critical Success",
    critical_success: "Critical Success",
    criticaloverreach: "Critical Overreach",
    critical_overreach: "Critical Overreach",
    overreach: "Overreach",
    chooseyourfate: "Choose Your Fate",
    choose_your_fate: "Choose Your Fate",
    despair: "Despair",
    botch: "Botch",
    dramaticfailure: "Dramatic Failure",
    dramatic_failure: "Dramatic Failure",
    exceptionalsuccess: "Exceptional Success",
    exceptional_success: "Exceptional Success",
    success: "Success",
    failure: "Failure",
    torpor: "Fell into Torpor",
    rage_loss: "Rage Lost",
    rage_lost: "Rage Lost",
  };

  const normalized = resultType.toLowerCase().replace(/[\s-]+/g, "_");
  if (knownMap[normalized]) {
    return knownMap[normalized];
  }
  const cleanKey = resultType.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (knownMap[cleanKey]) {
    return knownMap[cleanKey];
  }

  return resultType
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Renders a standardized, visually rich Discord Components V2 roll result:
 * 1. A standalone top-level line containing strictly the custom dice emojis
 *    so Discord renders them at full jumbo size (~48px).
 * 2. A sleek `CardComponent` (Discord Components V2 `ContainerBuilder`) with:
 *    - Top Section: Title, Character name, URLs, and Avatar thumbnail.
 *    - Separator
 *    - Text Display: Dice details (Formula / traits, pool, difficulty, dice values).
 *    - Separator + Text Display: Reroll details (differential & hunger warning) if present.
 *    - Separator + Text Display: Rouse check details / special checks if present.
 *    - Separator + Action Row: Interactive post-roll action buttons inside the card.
 *    - Separator + Bottom Section: Roll outcome and details with outcome thumbnail accessory.
 *
 * @param props - Roll result card properties
 * @returns `UIFragment` containing the standalone dice line and the styled Card container
 *
 * @example
 * ```typescript
 * RollResultCardComponent({
 *   diceTray: "<:crit:1> <:pass:2>",
 *   accentColor: 0xd4af37,
 *   title: "Pool 7 | Hunger 2 | Difficulty 3",
 *   authorLine: "Lucian Cross • Rolled by @Miki",
 *   resultSummary: "Rolled: 5 Sux vs Diff 3 (Margin +2)\n**Critical Win**",
 * })
 * ```
 */
export const RollResultCardComponent: UIComponent<RollResultCardProps> = ({
  diceTray,
  accentColor,
  title,
  authorLine,
  thumbnailUrl,
  urls,
  poolBreakdown,
  difficulty,
  resultSummary,
  diceBreakdown,
  rerollDiff,
  hungerWarning,
  specialEffects,
  notes,
  actionRow,
  outcomeImageUrl,
}) => {
  const cardBody: UIFragment[] = [];

  const safeDiceTray = diceTray?.trim() ? diceTray : "🎲";
  const safeTitle = title?.trim() ? title : "Roll Result";
  let safeSummary = resultSummary?.trim() ? resultSummary : "Completed roll.";
  // Upgrade any legacy **Outcome:** line to ## <Formatted Outcome>
  safeSummary = safeSummary.replace(
    /\*\*Outcome:\*\*\s*`?([A-Za-z0-9_]+)`?/i,
    (_: string, match: string): string => `## ${formatOutcomeText(match)}`
  );
  // Strip any explicit "Outcome: " prefix if passed in
  safeSummary = safeSummary.replace(/^##\s*Outcome:\s*/im, "## ");

  // 1. Top Section (only uses section if thumbnail is available): Title, Character name, URLs
  const topLines = [`### ${safeTitle}`, authorLine, urls].filter(Boolean);

  cardBody.push(
    SectionComponent({
      content: topLines.join("\n"),
      thumbnailUrl,
    })
  );

  // 2. Separator
  cardBody.push(DividerComponent());

  // 3. Text Display: Dice details (Formula / pool, dice values, and note)
  let poolLine = poolBreakdown?.trim();
  if (
    poolLine &&
    difficulty !== undefined &&
    difficulty > 0 &&
    !poolLine.includes("DC") &&
    !poolLine.includes("Diff")
  ) {
    poolLine = `${poolLine} vs DC ${difficulty}`;
  }

  const diceDetailsLines = [
    poolLine ? `> ${poolLine}` : null,
    diceBreakdown,
    notes ? `*Note: ${notes}*` : null,
  ].filter(Boolean);

  if (diceDetailsLines.length > 0) {
    cardBody.push(
      TextBlockComponent({
        content: diceDetailsLines.join("\n"),
      })
    );
  }

  // 4. Separator + Text Display: Reroll details (if available)
  const rerollLines = [rerollDiff, hungerWarning].filter(Boolean);

  if (rerollLines.length > 0) {
    cardBody.push(DividerComponent());
    cardBody.push(
      TextBlockComponent({
        content: rerollLines.join("\n"),
      })
    );
  }

  // 5. Separator + Text Display: Rouse check details (if available)
  if (specialEffects && specialEffects.length > 0) {
    cardBody.push(DividerComponent());
    cardBody.push(
      TextBlockComponent({
        content: specialEffects.join("\n"),
      })
    );
  }

  // 6. Separator + Action Row {buttons} (if available)
  if (actionRow) {
    cardBody.push(DividerComponent());
    cardBody.push(actionRow);
  }

  // 7. Separator + Section: Roll outcome and details + Outcome image thumbnail
  cardBody.push(DividerComponent());
  cardBody.push(
    SectionComponent({
      content: safeSummary,
      thumbnailUrl: outcomeImageUrl,
    })
  );

  return [
    // 1. Standalone top line: ONLY custom dice emojis
    TextBlockComponent({
      content: safeDiceTray,
    }),
    // 2. Card container embed with outcome accent color and rich metadata
    CardComponent({
      accentColor,
      body: cardBody,
    }),
  ];
};
