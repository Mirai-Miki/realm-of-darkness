import {
  RealmError,
  type Character5thData,
  type CharacterData,
  type ICharacter5th,
  type IDamageTracker5th,
  type Wod5AttributesData,
  type Wod5SkillsData,
} from "@realm/common";

import { Character } from "./character.entity";
import { DamageTracker5th } from "./value-objects/damage-tracker-5th.vo";
import {
  EffectResolutionEngine,
  type ResolvedCharacterSheet,
} from "../../services/effects/effect-resolution.service";

/**
 * Base Character5th entity.
 * Contains shared 5th Edition mechanics (V5, H5, W5).
 *
 * @remarks
 * This class provides the foundation for all 5th Edition game systems:
 * - Vampire: The Masquerade 5th Edition
 * - Hunter: The Reckoning 5th Edition
 * - Werewolf: The Apocalypse 5th Edition
 *
 * Common 5th Edition mechanics:
 * - Superficial/Aggravated damage tracking
 * - 9 Attributes (Strength, Dexterity, Stamina, Charisma, Manipulation, Composure, Intelligence, Wits, Resolve)
 * - Skills with specialties
 *
 * This entity trusts that data passed to constructor is already validated at
 * boundaries (API/Bot edge, Repository edge). It only prevents internal
 * mutations that would violate business rules.
 */
export abstract class Character5th extends Character implements ICharacter5th {
  protected _health: IDamageTracker5th;
  protected _willpower: IDamageTracker5th;
  protected _attributes: Wod5AttributesData;
  protected _skills: Wod5SkillsData;

  constructor(data: Character5thData) {
    // Trust the data - already validated at boundary
    super(data);

    // Initialize from actual Data
    this._health = new DamageTracker5th(data.health);
    this._willpower = new DamageTracker5th(data.willpower);
    this._attributes = data.attributes;
    this._skills = data.skills;
  }

  // ============================================================================
  // 5th Edition Mechanics
  // ============================================================================

  get health(): IDamageTracker5th {
    return this._health;
  }

  get willpower(): IDamageTracker5th {
    return this._willpower;
  }

  get attributes(): Wod5AttributesData {
    return this._attributes;
  }

  get skills(): Wod5SkillsData {
    return this._skills;
  }

  /**
   * Applies superficial and/or aggravated damage to Health.
   *
   * @param damage - Object containing optional superficial and/or aggravated amounts
   */
  public takeHealthDamage(damage: {
    superficial?: number;
    aggravated?: number;
  }): void {
    if (damage.superficial) {
      this._health = this._health.takeSuperficial(damage.superficial);
    }
    if (damage.aggravated) {
      this._health = this._health.takeAggravated(damage.aggravated);
    }
  }

  /**
   * Heals superficial and/or aggravated damage from Health.
   *
   * @param heal - Object containing optional superficial and/or aggravated amounts to heal
   */
  public healHealthDamage(heal: {
    superficial?: number;
    aggravated?: number;
  }): void {
    if (heal.superficial) {
      this._health = this._health.healSuperficial(heal.superficial);
    }
    if (heal.aggravated) {
      this._health = this._health.healAggravated(heal.aggravated);
    }
  }

  /**
   * Sets superficial and/or aggravated damage on Health directly.
   *
   * @param damage - Object containing optional superficial and/or aggravated values
   */
  public setHealthDamage(damage: {
    superficial?: number;
    aggravated?: number;
  }): void {
    this._health = this._health.setDamage(damage);
  }

  /**
   * Applies superficial and/or aggravated damage to Willpower.
   *
   * @param damage - Object containing optional superficial and/or aggravated amounts
   */
  public takeWillpowerDamage(damage: {
    superficial?: number;
    aggravated?: number;
  }): void {
    if (damage.superficial) {
      this._willpower = this._willpower.takeSuperficial(damage.superficial);
    }
    if (damage.aggravated) {
      this._willpower = this._willpower.takeAggravated(damage.aggravated);
    }
  }

  /**
   * Heals superficial and/or aggravated damage from Willpower.
   *
   * @param heal - Object containing optional superficial and/or aggravated amounts to heal
   */
  public healWillpowerDamage(heal: {
    superficial?: number;
    aggravated?: number;
  }): void {
    if (heal.superficial) {
      this._willpower = this._willpower.healSuperficial(heal.superficial);
    }
    if (heal.aggravated) {
      this._willpower = this._willpower.healAggravated(heal.aggravated);
    }
  }

  /**
   * Sets superficial and/or aggravated damage on Willpower directly.
   *
   * @param damage - Object containing optional superficial and/or aggravated values
   */
  public setWillpowerDamage(damage: {
    superficial?: number;
    aggravated?: number;
  }): void {
    this._willpower = this._willpower.setDamage(damage);
  }

  /**
   * Sets the total Health boxes on the character.
   *
   * @param total - New total Health boxes (1-20)
   */
  public setHealthTotal(total: number): void {
    this._health = this._health.setTotal(Math.max(1, Math.min(20, total)));
  }

  /**
   * Sets the total Willpower boxes on the character.
   *
   * @param total - New total Willpower boxes (1-20)
   */
  public setWillpowerTotal(total: number): void {
    this._willpower = this._willpower.setTotal(
      Math.max(1, Math.min(20, total))
    );
  }

  /**
   * Number of undamaged Health boxes remaining.
   */
  public get undamagedHealth(): number {
    return Math.max(
      0,
      this._health.total - this._health.superficial - this._health.aggravated
    );
  }

  /**
   * Number of undamaged Willpower boxes remaining.
   */
  public get undamagedWillpower(): number {
    return Math.max(
      0,
      this._willpower.total -
        this._willpower.superficial -
        this._willpower.aggravated
    );
  }

  /**
   * Whether the character has Willpower available to spend (either undamaged or superficial).
   *
   * As per V5 Corebook p. 128-129, when all Willpower is filled with Aggravated damage,
   * no further Willpower can be spent.
   */
  public get canSpendWillpower(): boolean {
    return this.undamagedWillpower > 0 || this._willpower.superficial > 0;
  }

  /**
   * Spends 1 Superficial Willpower damage for a 5th Edition Willpower reroll.
   *
   * @throws {RealmError} If character has no spendable Willpower remaining
   */
  public spendWillpowerForReroll(): void {
    if (!this.canSpendWillpower) {
      throw new RealmError(
        "Cannot spend Willpower: all Willpower boxes are Aggravated damage",
        {
          fields: { characterId: this.id },
        }
      );
    }
    this.takeWillpowerDamage({ superficial: 1 });
  }

  /**
   * Resolves the numeric rating of a 5th Edition attribute by key.
   *
   * @param attributeKey - Attribute key (e.g. "strength", "charisma")
   * @returns Numeric rating (0 if not found)
   */
  public getAttributeRating(attributeKey: string): number {
    const map = this._attributes as unknown as Record<string, number>;
    return map[attributeKey] ?? 0;
  }

  /**
   * Resolves the numeric rating of a 5th Edition skill by key.
   *
   * @param skillKey - Skill key (e.g. "brawl", "animalKen")
   * @returns Numeric rating (0 if not found)
   */
  public getSkillRating(skillKey: string): number {
    const map = this._skills as unknown as Record<
      string,
      { rating: number; specialties?: readonly string[] }
    >;
    return map[skillKey]?.rating ?? 0;
  }

  /**
   * Returns the effective Health maximum taking active effects into account.
   *
   * @param resolvedSheet - Optional pre-resolved sheet to avoid recomputation
   */
  public getEffectiveHealthTotal(
    resolvedSheet?: ResolvedCharacterSheet
  ): number {
    const engine = new EffectResolutionEngine();
    const resolved =
      resolvedSheet ?? engine.resolve(this.toData() as CharacterData);
    return Math.max(
      1,
      Math.round(engine.getEffectiveStatValue(resolved, "tracker.health.max"))
    );
  }

  /**
   * Resolves the numeric rating of any 5th Edition trait (attribute or skill) by key.
   *
   * @param traitKey - Trait key (e.g. "strength", "brawl", "resolve")
   * @param resolvedSheet - Optional pre-resolved sheet containing active effect modifiers
   * @returns Numeric rating (0 if not found)
   */
  public getTraitRating(
    traitKey: string,
    resolvedSheet?: ResolvedCharacterSheet
  ): number {
    const attrMap = this._attributes as unknown as Record<string, number>;
    const isAttr = traitKey in attrMap;
    if (resolvedSheet) {
      const engine = new EffectResolutionEngine();
      const canonical = isAttr ? `attribute.${traitKey}` : `skill.${traitKey}`;
      return engine.getEffectiveStatValue(resolvedSheet, canonical);
    }
    if (isAttr) {
      return attrMap[traitKey] ?? 0;
    }
    return this.getSkillRating(traitKey);
  }

  /**
   * Resolves the specialties list of a 5th Edition skill by key.
   *
   * @param skillKey - Skill key
   * @returns Array of specialty strings
   */
  public getSkillSpecialties(skillKey: string): readonly string[] {
    const map = this._skills as unknown as Record<
      string,
      { rating: number; specialties?: readonly string[] }
    >;
    return map[skillKey]?.specialties ?? [];
  }

  /**
   * Builds a dice pool from an arbitrary list of 1 to 3 traits (attributes, skills) plus optional modifier.
   * Total pool is capped at 50 dice.
   *
   * @param options - Selected traits list and optional numeric modifier
   * @returns Calculated dice pool (1-50) and breakdown array
   */
  public buildCustomTraitPool(options: {
    traits?: readonly string[];
    modifier?: number;
    resolvedSheet?: ResolvedCharacterSheet;
  }): { pool: number; breakdown: string[] } {
    const breakdown: string[] = [];
    let total = 0;

    const formatLabel = (key: string): string => {
      const spaced = key.replace(/([A-Z])/g, " $1");
      return spaced.charAt(0).toUpperCase() + spaced.slice(1);
    };

    const traits = (options.traits ?? []).slice(0, 3);
    for (const key of traits) {
      const rating = this.getTraitRating(key, options.resolvedSheet);
      total += rating;
      breakdown.push(`${formatLabel(key)} (${rating})`);
    }

    const mod = options.modifier ?? 0;
    if (mod !== 0) {
      total += mod;
      breakdown.push(`Mod (${mod > 0 ? `+${mod}` : mod})`);
    }

    return {
      pool: Math.max(1, Math.min(50, total)),
      breakdown,
    };
  }

  /**
   * Builds a dice pool and human-readable breakdown from the character's 5th Edition traits.
   *
   * @param options - Selected attribute, skill, and numeric modifier
   * @returns Calculated dice pool (minimum 1, max 50) and breakdown array
   *
   * @example
   * ```typescript
   * const { pool, breakdown } = character.buildTraitPool({
   *   attribute: "strength",
   *   skill: "brawl",
   *   modifier: 1,
   * });
   * ```
   */
  public buildTraitPool(options: {
    attribute?: string;
    skill?: string;
    modifier?: number;
  }): { pool: number; breakdown: string[] } {
    const traits: string[] = [];
    if (options.attribute) traits.push(options.attribute);
    if (options.skill) traits.push(options.skill);
    return this.buildCustomTraitPool({
      traits,
      modifier: options.modifier,
    });
  }

  // ============================================================================
  // Serialization
  // ============================================================================

  override toData(): Character5thData {
    return {
      ...super.toData(),
      experience: {
        current: this._experience.current,
        total: this._experience.total,
      },
      health: {
        total: this._health.total,
        superficial: this._health.superficial,
        aggravated: this._health.aggravated,
      },
      willpower: {
        total: this._willpower.total,
        superficial: this._willpower.superficial,
        aggravated: this._willpower.aggravated,
      },
      attributes: this._attributes,
      skills: this._skills,
      activeEffects: [...this._activeEffects],
    };
  }
}
