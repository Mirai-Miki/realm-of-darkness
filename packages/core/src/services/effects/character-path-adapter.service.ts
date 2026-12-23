/**
 * Cross-splat canonical path adapter mapping uniform effect paths
 * (`attribute.*`, `skill.*`, `tracker.*.max`, `stat.*`, `derived.*`, `sheet.*`)
 * across 5th Edition, 20th Anniversary, and future character sheet layouts.
 *
 * @packageDocumentation
 */

import type { CharacterData } from "@realm/common";
import { Splat } from "@realm/common";
import { getBloodSurgeDice, getMendAmount } from "../dice/v5-dice.util";
import { calculateWoundPenalty20th } from "../dice/wod20-dice.service";

const FIFTH_EDITION_SPLATS: ReadonlySet<Splat> = new Set([
  Splat.Vampire5th,
  Splat.Werewolf5th,
  Splat.Hunter5th,
  Splat.Human5th,
  Splat.Ghoul5th,
]);

const FORBIDDEN_PATH_SEGMENTS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const V5_ATTRIBUTE_CATEGORIES: Record<string, readonly string[]> = {
  physical: ["strength", "dexterity", "stamina"],
  social: ["charisma", "manipulation", "composure"],
  mental: ["intelligence", "wits", "resolve"],
};

const V20_ATTRIBUTE_CATEGORIES: Record<string, readonly string[]> = {
  physical: ["strength", "dexterity", "stamina"],
  social: ["charisma", "manipulation", "appearance"],
  mental: ["perception", "intelligence", "wits"],
};

const V5_SKILL_CATEGORIES: Record<string, readonly string[]> = {
  physical: [
    "athletics",
    "brawl",
    "craft",
    "drive",
    "firearms",
    "melee",
    "larceny",
    "stealth",
    "survival",
  ],
  social: [
    "animalKen",
    "etiquette",
    "insight",
    "intimidation",
    "leadership",
    "performance",
    "persuasion",
    "streetwise",
    "subterfuge",
  ],
  mental: [
    "academics",
    "awareness",
    "finance",
    "investigation",
    "medicine",
    "occult",
    "politics",
    "science",
    "technology",
  ],
};

const V20_SKILL_CATEGORIES: Record<string, readonly string[]> = {
  physical: [
    "alertness",
    "athletics",
    "awareness",
    "brawl",
    "empathy",
    "expression",
    "intimidation",
    "leadership",
    "streetwise",
    "subterfuge",
  ],
  social: [
    "animalKen",
    "crafts",
    "drive",
    "etiquette",
    "firearms",
    "larceny",
    "melee",
    "performance",
    "stealth",
    "survival",
  ],
  mental: [
    "academics",
    "computer",
    "finance",
    "investigation",
    "law",
    "medicine",
    "occult",
    "politics",
    "science",
    "technology",
  ],
};

/**
 * Checks whether a splat belongs to 5th Edition.
 */
export function is5thEditionSplat(splat: Splat): boolean {
  return FIFTH_EDITION_SPLATS.has(splat);
}

/**
 * Computes V5 Bane Severity from effective Blood Potency rating (0..10).
 *
 * Per V5 Corebook p. 216: BP 0 => 0, BP 1-2 => 2, BP 3-4 => 3, BP 5-6 => 4,
 * BP 7-8 => 5, BP 9-10 => 6.
 */
export function getBaneSeverity5th(bloodPotency: number): number {
  const bp = Math.max(0, Math.min(10, Math.floor(bloodPotency)));
  if (bp === 0) return 0;
  return Math.floor((bp + 1) / 2) + 1;
}

/**
 * Extracts numeric rating from either a plain number (5th attributes) or `{ rating }` object.
 */
function readRatingEntry(entry: unknown): number | undefined {
  if (typeof entry === "number" && Number.isFinite(entry)) {
    return entry;
  }
  if (
    typeof entry === "object" &&
    entry !== null &&
    "rating" in entry &&
    typeof entry.rating === "number" &&
    Number.isFinite(entry.rating)
  ) {
    return entry.rating;
  }
  return undefined;
}

/**
 * Safely traverses a dot-separated path on an arbitrary object while blocking prototype pollution.
 */
function readSafeDotPath(root: unknown, dotPath: string): unknown {
  const segments = dotPath.split(".");
  let current: unknown = root;
  for (const segment of segments) {
    if (!segment || FORBIDDEN_PATH_SEGMENTS.has(segment)) {
      return undefined;
    }
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/**
 * Adapter translating canonical effect paths to edition-specific character sheet fields.
 */
export class CharacterPathAdapter {
  /**
   * Expands wildcard or category paths (e.g. `attribute.physical`, `skill.*`)
   * into concrete canonical target paths for the given character's splat.
   * Non-wildcard paths are returned as a single-element array.
   *
   * @param character - Target character data DTO
   * @param path - Canonical path or category wildcard
   * @returns Concrete canonical paths
   */
  public expandTargetPaths(character: CharacterData, path: string): string[] {
    const is5th = is5thEditionSplat(character.splat);
    const attrCategories = is5th
      ? V5_ATTRIBUTE_CATEGORIES
      : V20_ATTRIBUTE_CATEGORIES;
    const skillCategories = is5th ? V5_SKILL_CATEGORIES : V20_SKILL_CATEGORIES;

    if (path.startsWith("attribute.")) {
      const key = path.slice("attribute.".length);
      if (key === "*") {
        return Object.values(attrCategories)
          .flat()
          .map((attr) => `attribute.${attr}`);
      }
      const group = attrCategories[key];
      if (group) {
        return group.map((attr) => `attribute.${attr}`);
      }
    }

    if (path.startsWith("skill.")) {
      const key = path.slice("skill.".length);
      if (key === "*") {
        return Object.values(skillCategories)
          .flat()
          .map((skill) => `skill.${skill}`);
      }
      const group = skillCategories[key];
      if (group) {
        return group.map((skill) => `skill.${skill}`);
      }
    }

    return [path];
  }

  /**
   * Returns all trait category labels (`category:physical`, `category:social`, `category:mental`)
   * associated with a trait key (`strength`, `brawl`, etc.) for a given splat.
   *
   * @param splat - Character splat
   * @param traitKey - Attribute or skill key (with or without `attribute.`/`skill.` prefix)
   * @returns Matching category names
   */
  public getTraitCategories(splat: Splat, traitKey: string): string[] {
    const normalized = traitKey
      .replace(/^attribute\./, "")
      .replace(/^skill\./, "");
    const is5th = is5thEditionSplat(splat);
    const attrCategories = is5th
      ? V5_ATTRIBUTE_CATEGORIES
      : V20_ATTRIBUTE_CATEGORIES;
    const skillCategories = is5th ? V5_SKILL_CATEGORIES : V20_SKILL_CATEGORIES;
    const categories = new Set<string>();

    for (const [cat, keys] of Object.entries(attrCategories)) {
      if (keys.includes(normalized)) categories.add(cat);
    }
    for (const [cat, keys] of Object.entries(skillCategories)) {
      if (keys.includes(normalized)) categories.add(cat);
    }

    return [...categories];
  }

  /**
   * Reads the unmodified base numeric value at a canonical path on a character sheet.
   *
   * @param character - Character data DTO
   * @param path - Canonical path (e.g. `attribute.strength`, `tracker.health.max`, `stat.bloodPotency`, `sheet.foo`)
   * @returns Numeric base value (0 if absent or non-numeric)
   */
  public readBaseValue(character: CharacterData, path: string): number {
    const rawRecord = character as unknown as Record<string, unknown>;

    if (path.startsWith("attribute.")) {
      const key = path.slice("attribute.".length);
      const attrs = rawRecord.attributes as Record<string, unknown> | undefined;
      return readRatingEntry(attrs?.[key]) ?? 0;
    }

    if (path.startsWith("skill.")) {
      const key = path.slice("skill.".length);
      const skills = rawRecord.skills as Record<string, unknown> | undefined;
      return readRatingEntry(skills?.[key]) ?? 0;
    }

    if (path.startsWith("tracker.") && path.endsWith(".max")) {
      const trackerKey = path.slice("tracker.".length, -".max".length);
      const tracker = rawRecord[trackerKey] as
        Record<string, unknown> | undefined;
      const total = tracker?.total;
      return typeof total === "number" && Number.isFinite(total) ? total : 0;
    }

    if (path.startsWith("stat.")) {
      const key = path.slice("stat.".length);
      const entry = rawRecord[key];
      if (typeof entry === "number" && Number.isFinite(entry)) {
        return entry;
      }
      if (typeof entry === "object" && entry !== null) {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.total === "number") return obj.total;
        if (typeof obj.value === "number") return obj.value;
        if (typeof obj.permanent === "number") return obj.permanent;
        if (typeof obj.current === "number") return obj.current;
      }
      return 0;
    }

    if (path.startsWith("sheet.")) {
      const dotPath = path.slice("sheet.".length);
      const value = readSafeDotPath(character, dotPath);
      return readRatingEntry(value) ?? 0;
    }

    if (path.startsWith("derived.")) {
      return this.computeDerivedValue(character, path, (p) =>
        this.readBaseValue(character, p)
      );
    }

    return 0;
  }

  /**
   * Computes a virtual `derived.*` stat using a caller-provided lookup for Phase-1 resolved values.
   *
   * @param character - Character data DTO
   * @param path - Derived path (e.g. `derived.baneSeverity`, `derived.woundPenalty`)
   * @param readEffective - Callback returning Phase-1 effective values for base traits/stats
   * @returns Computed derived numeric value
   */
  public computeDerivedValue(
    character: CharacterData,
    path: string,
    readEffective: (statPath: string) => number
  ): number {
    const is5th = is5thEditionSplat(character.splat);

    switch (path) {
      case "derived.baneSeverity":
        return character.splat === Splat.Vampire5th
          ? getBaneSeverity5th(readEffective("stat.bloodPotency"))
          : 0;

      case "derived.bloodSurgeDice":
        return character.splat === Splat.Vampire5th
          ? getBloodSurgeDice(readEffective("stat.bloodPotency"))
          : 0;

      case "derived.mendAmount":
        return character.splat === Splat.Vampire5th
          ? getMendAmount(readEffective("stat.bloodPotency"))
          : 0;

      case "derived.healthUndamaged": {
        const total = readEffective("tracker.health.max");
        if (is5th && "superficial" in character.health) {
          return Math.max(
            0,
            total - character.health.superficial - character.health.aggravated
          );
        }
        if ("bashing" in character.health) {
          return Math.max(
            0,
            total -
              character.health.bashing -
              character.health.lethal -
              character.health.aggravated
          );
        }
        return total;
      }

      case "derived.willpowerUndamaged": {
        const total = readEffective("tracker.willpower.max");
        if (is5th && "superficial" in character.willpower) {
          return Math.max(
            0,
            total -
              character.willpower.superficial -
              character.willpower.aggravated
          );
        }
        if ("current" in character.willpower) {
          return Math.max(0, character.willpower.current);
        }
        return total;
      }

      case "derived.impairmentPenalty": {
        if (is5th && "superficial" in character.health) {
          const healthMax = readEffective("tracker.health.max");
          const dmg =
            character.health.superficial + character.health.aggravated;
          return dmg >= healthMax ? -2 : 0;
        }
        return 0;
      }

      case "derived.woundPenalty": {
        if (!is5th && "bashing" in character.health) {
          const effectiveTotal = Math.max(
            7,
            Math.round(readEffective("tracker.health.max"))
          );
          const result = calculateWoundPenalty20th({
            total: effectiveTotal,
            bashing: character.health.bashing,
            lethal: character.health.lethal,
            aggravated: character.health.aggravated,
          });
          return result.penalty;
        }
        return 0;
      }

      case "derived.initiativeBase":
        return (
          readEffective("attribute.dexterity") + readEffective("attribute.wits")
        );

      default:
        return 0;
    }
  }

  /**
   * Collects baseline predicate tags describing the character's current splat and health state.
   *
   * @param character - Character data DTO
   * @param readEffective - Callback returning resolved tracker maximums
   * @returns Set of baseline `self:*` tags
   */
  public collectBaseTags(
    character: CharacterData,
    readEffective?: (statPath: string) => number
  ): Set<string> {
    const tags = new Set<string>([
      `self:splat:${character.splat}`,
      is5thEditionSplat(character.splat)
        ? "self:edition:5th"
        : "self:edition:20th",
    ]);

    const read = readEffective ?? ((p) => this.readBaseValue(character, p));

    if (
      is5thEditionSplat(character.splat) &&
      "superficial" in character.health
    ) {
      const max = read("tracker.health.max");
      const dmg = character.health.superficial + character.health.aggravated;
      if (dmg >= max) {
        tags.add("self:impaired");
        tags.add("self:health:impaired");
      }
      if (character.health.aggravated >= max) {
        tags.add("self:incapacitated");
      }
    }

    if (character.splat === Splat.Werewolf5th) {
      tags.add(`self:form:${character.form.toLowerCase()}`);
    }

    if (character.splat === Splat.Hunter5th && character.despair) {
      tags.add("self:despair");
    }

    return tags;
  }

  /**
   * Reads the effective numeric value of a canonical path from a character's base sheet
   * and an optional resolved stats map.
   *
   * @param character - Base character data
   * @param path - Canonical path
   * @param effectiveMap - Optional resolved stat values keyed by path
   * @returns Effective numeric value
   */
  public getNumericValue(
    character: CharacterData,
    path: string,
    effectiveMap?: ReadonlyMap<string, number>
  ): number {
    if (effectiveMap?.has(path)) {
      return effectiveMap.get(path) ?? 0;
    }
    return this.readBaseValue(character, path);
  }
}
