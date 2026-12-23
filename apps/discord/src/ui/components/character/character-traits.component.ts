import { TextDisplayBuilder } from "discord.js";
import { Splat } from "@realm/common";
import {
  EffectResolutionEngine,
  type ResolvedCharacterSheet,
} from "@realm/core";
import { formatDotRating } from "../../utils";
import type { CharacterData } from "@realm/common";
import type { UIComponent } from "../../engine";

const effectEngine = new EffectResolutionEngine();

/**
 * Formats a dot rating string using custom application dot emojis.
 *
 * @param rating - Number of filled dots
 * @param max - Maximum number of dots (default: 5)
 * @returns Formatted dots line
 */
export function formatDots(rating: number, max: number = 5): string {
  const safeRating = Math.max(0, Math.min(rating, max));
  return `${formatDotRating(safeRating, max)} (${safeRating})`;
}

/**
 * Props for `CharacterTraitsComponent`.
 */
export interface CharacterTraitsProps {
  /** The full character data DTO */
  character: CharacterData;
  /** Optional pre-resolved sheet projection used to highlight modified traits */
  resolvedSheet?: ResolvedCharacterSheet;
}

/**
 * Formats a trait rating, displaying `base → effective` when active effects alter it.
 */
function formatTraitDots(
  key: string,
  base: number,
  prefix: "attribute" | "skill",
  resolvedSheet?: ResolvedCharacterSheet
): string {
  const effective = resolvedSheet
    ? effectEngine.getEffectiveStatValue(resolvedSheet, `${prefix}.${key}`)
    : base;
  const clamped = Math.max(0, Math.min(Math.round(effective), 5));
  if (effective !== base) {
    return `${formatDotRating(clamped, 5)} (${base} → ${effective})`;
  }
  return formatDots(base);
}

/**
 * Capitalizes a trait key for display (e.g. `animalKen` -> `Animal Ken`).
 */
function formatTraitName(key: string): string {
  const withSpaces = key.replace(/([A-Z])/g, " $1");
  return withSpaces.charAt(0).toUpperCase() + withSpaces.slice(1);
}

/**
 * Internal representation of a trait entry with rating and specialties.
 */
interface TraitEntry {
  rating: number;
  specialties?: readonly string[];
}

const FIFTH_EDITION_SPLATS: readonly Splat[] = [
  Splat.Vampire5th,
  Splat.Werewolf5th,
  Splat.Hunter5th,
  Splat.Human5th,
  Splat.Ghoul5th,
];

/**
 * Renders Attributes and Skills formatted for either 5th Edition or 20th Anniversary Edition
 * using custom dot emojis.
 *
 * @param props - Character data record
 * @returns `TextDisplayBuilder` containing formatted traits
 */
export const CharacterTraitsComponent: UIComponent<CharacterTraitsProps> = ({
  character,
  resolvedSheet,
}) => {
  const is5th = FIFTH_EDITION_SPLATS.includes(character.splat);

  const lines: string[] = [];

  if (is5th && "attributes" in character && "skills" in character) {
    const attrs = character.attributes as unknown as Record<string, number>;
    const skills = character.skills as unknown as Record<string, TraitEntry>;

    lines.push("## Attributes");
    lines.push(
      `**Strength:** ${formatTraitDots("strength", attrs.strength ?? 1, "attribute", resolvedSheet)} | **Charisma:** ${formatTraitDots("charisma", attrs.charisma ?? 1, "attribute", resolvedSheet)} | **Intelligence:** ${formatTraitDots("intelligence", attrs.intelligence ?? 1, "attribute", resolvedSheet)}`
    );
    lines.push(
      `**Dexterity:** ${formatTraitDots("dexterity", attrs.dexterity ?? 1, "attribute", resolvedSheet)} | **Manipulation:** ${formatTraitDots("manipulation", attrs.manipulation ?? 1, "attribute", resolvedSheet)} | **Wits:** ${formatTraitDots("wits", attrs.wits ?? 1, "attribute", resolvedSheet)}`
    );
    lines.push(
      `**Stamina:** ${formatTraitDots("stamina", attrs.stamina ?? 1, "attribute", resolvedSheet)} | **Composure:** ${formatTraitDots("composure", attrs.composure ?? 1, "attribute", resolvedSheet)} | **Resolve:** ${formatTraitDots("resolve", attrs.resolve ?? 1, "attribute", resolvedSheet)}`
    );

    lines.push("\n## Skills");
    const skillEntries = Object.entries(skills);
    const trained = skillEntries.filter(([skillKey, s]) => {
      const effective = resolvedSheet
        ? effectEngine.getEffectiveStatValue(resolvedSheet, `skill.${skillKey}`)
        : s.rating;
      return s.rating > 0 || effective > 0;
    });
    if (trained.length > 0) {
      for (const [name, data] of trained) {
        const specs = resolvedSheet
          ? effectEngine.getEffectiveSpecialties(resolvedSheet, name)
          : (data.specialties ?? []);
        const spec = specs.length > 0 ? ` *(${specs.join(", ")})*` : "";
        lines.push(
          `• **${formatTraitName(name)}:** ${formatTraitDots(name, data.rating, "skill", resolvedSheet)}${spec}`
        );
      }
    } else {
      lines.push("*No skills trained yet (all ratings at 0).*");
    }
  } else if ("attributes" in character && "skills" in character) {
    // 20th Anniversary Edition
    const attrs = character.attributes as unknown as Record<string, TraitEntry>;
    const skills = character.skills as unknown as Record<string, TraitEntry>;

    lines.push("## Attributes");
    lines.push(
      `**Strength:** ${formatTraitDots("strength", attrs.strength?.rating ?? 1, "attribute", resolvedSheet)} | **Charisma:** ${formatTraitDots("charisma", attrs.charisma?.rating ?? 1, "attribute", resolvedSheet)} | **Perception:** ${formatTraitDots("perception", attrs.perception?.rating ?? 1, "attribute", resolvedSheet)}`
    );
    lines.push(
      `**Dexterity:** ${formatTraitDots("dexterity", attrs.dexterity?.rating ?? 1, "attribute", resolvedSheet)} | **Manipulation:** ${formatTraitDots("manipulation", attrs.manipulation?.rating ?? 1, "attribute", resolvedSheet)} | **Intelligence:** ${formatTraitDots("intelligence", attrs.intelligence?.rating ?? 1, "attribute", resolvedSheet)}`
    );
    lines.push(
      `**Stamina:** ${formatTraitDots("stamina", attrs.stamina?.rating ?? 1, "attribute", resolvedSheet)} | **Appearance:** ${formatTraitDots("appearance", attrs.appearance?.rating ?? 1, "attribute", resolvedSheet)} | **Wits:** ${formatTraitDots("wits", attrs.wits?.rating ?? 1, "attribute", resolvedSheet)}`
    );

    lines.push("\n## Abilities");
    const abilityEntries = Object.entries(skills);
    const trained = abilityEntries.filter(([, s]) => s.rating > 0);
    if (trained.length > 0) {
      for (const [name, data] of trained) {
        const specs = resolvedSheet
          ? effectEngine.getEffectiveSpecialties(resolvedSheet, name)
          : (data.specialties ?? []);
        const spec = specs.length > 0 ? ` *(${specs.join(", ")})*` : "";
        lines.push(
          `• **${formatTraitName(name)}:** ${formatTraitDots(name, data.rating, "skill", resolvedSheet)}${spec}`
        );
      }
    } else {
      lines.push("*No abilities trained yet (all ratings at 0).*");
    }
  }

  return new TextDisplayBuilder().setContent(lines.join("\n"));
};
