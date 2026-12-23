import type {
  Character20thData,
  CharacterData,
  ICharacter20th,
  IHealthTracker20th,
  IWillpowerTracker20th,
  Wod20AttributesData,
  Wod20InitiativeResult,
  Wod20SkillsData,
  Wod20WoundPenalty,
} from "@realm/common";

import { Character } from "./character.entity";
import { HealthTracker20th } from "./value-objects/health-tracker-20th.vo";
import { WillpowerTracker20th } from "./value-objects/willpower-tracker-20th.vo";
import {
  calculateWoundPenalty20th,
  type Wod20DiceService,
} from "../../services/dice/wod20-dice.service";
import {
  EffectResolutionEngine,
  type ResolvedCharacterSheet,
} from "../../services/effects/effect-resolution.service";

/**
 * Base Character20th entity.
 * Contains shared 20th Anniversary Edition mechanics.
 *
 * @remarks
 * This class provides the foundation for all 20th Anniversary game systems:
 * - Vampire: The Masquerade 20th Anniversary
 * - Werewolf: The Apocalypse 20th Anniversary
 * - Mage: The Ascension 20th Anniversary
 * - Changeling: The Dreaming 20th Anniversary
 * - Wraith: The Oblivion 20th Anniversary
 *
 * Common 20th Anniversary mechanics:
 * - Bashing/Lethal/Aggravated damage tracking
 * - 9 Attributes with specialties
 * - Skills (Talents/Skills/Knowledges) with specialties
 * - Willpower (current/total)
 *
 * This entity trusts that data passed to constructor is already validated at
 * boundaries (API/Bot edge, Repository edge). It only prevents internal
 * mutations that would violate business rules.
 */
export abstract class Character20th
  extends Character
  implements ICharacter20th
{
  protected _health: IHealthTracker20th;
  protected _willpower: IWillpowerTracker20th;
  protected _attributes: Wod20AttributesData;
  protected _skills: Wod20SkillsData;

  constructor(data: Character20thData) {
    // Trust the data - already validated at boundary
    super(data);

    // Initialize from actual Data
    this._health = new HealthTracker20th(data.health);
    this._willpower = new WillpowerTracker20th(data.willpower);
    this._attributes = data.attributes;
    this._skills = data.skills;
  }

  // ============================================================================
  // 20th Anniversary Mechanics
  // ============================================================================

  get health(): IHealthTracker20th {
    return this._health;
  }

  get willpower(): IWillpowerTracker20th {
    return this._willpower;
  }

  get attributes(): Wod20AttributesData {
    return this._attributes;
  }

  get skills(): Wod20SkillsData {
    return this._skills;
  }

  /**
   * Applies bashing, lethal, and/or aggravated damage to Health.
   *
   * @param damage - Object containing optional bashing, lethal, and/or aggravated amounts
   */
  public takeHealthDamage(damage: {
    bashing?: number;
    lethal?: number;
    aggravated?: number;
  }): void {
    this._health = this._health.takeDamage(damage);
  }

  /**
   * Heals bashing, lethal, and/or aggravated damage from Health.
   *
   * @param heal - Object containing optional bashing, lethal, and/or aggravated amounts
   */
  public healHealthDamage(heal: {
    bashing?: number;
    lethal?: number;
    aggravated?: number;
  }): void {
    this._health = this._health.heal(heal);
  }

  /**
   * Sets damage values on Health directly.
   *
   * @param damage - Object containing optional bashing, lethal, and/or aggravated values
   */
  public setHealthDamage(damage: {
    bashing?: number;
    lethal?: number;
    aggravated?: number;
  }): void {
    this._health = this._health.setCurrent(damage);
  }

  /**
   * Sets the total Health boxes on the character (clamped 7..15).
   *
   * @param total - New total health boxes
   */
  public setHealthTotal(total: number): void {
    this._health = this._health.setTotal(Math.max(7, Math.min(15, total)));
  }

  /**
   * Spends temporary Willpower points.
   *
   * @param amount - Points to spend
   */
  public spendWillpower(amount: number): void {
    this._willpower = this._willpower.spend(amount);
  }

  /**
   * Restores temporary Willpower points.
   *
   * @param amount - Points to restore
   */
  public restoreWillpower(amount: number): void {
    this._willpower = this._willpower.restore(amount);
  }

  /**
   * Sets current temporary Willpower directly.
   *
   * @param value - New current value
   */
  public setWillpowerCurrent(value: number): void {
    this._willpower = this._willpower.setCurrent(value);
  }

  /**
   * Sets the permanent Willpower total (clamped 1..10).
   *
   * @param total - New total Willpower rating
   */
  public setWillpowerTotal(total: number): void {
    const safeTotal = Math.max(1, Math.min(10, total));
    this._willpower = new WillpowerTracker20th({
      total: safeTotal,
      current: Math.min(this._willpower.current, safeTotal),
    });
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
      7,
      Math.round(engine.getEffectiveStatValue(resolved, "tracker.health.max"))
    );
  }

  /**
   * Calculates the character's current 20th Anniversary Edition wound penalty.
   *
   * @returns Wound penalty info (`penalty`, `label`, `description`, `incapacitated`)
   */
  public getWoundPenalty(): Wod20WoundPenalty {
    return calculateWoundPenalty20th(this._health);
  }

  /**
   * Resolves the numeric rating of a 20th Edition attribute by key.
   *
   * @param attributeKey - Attribute key (e.g. "strength", "perception")
   * @returns Numeric rating (0 if not found)
   */
  public getAttributeRating(attributeKey: string): number {
    const map = this._attributes as unknown as Record<
      string,
      { rating: number; specialties?: readonly string[] }
    >;
    return map[attributeKey]?.rating ?? 0;
  }

  /**
   * Resolves the numeric rating of a 20th Edition ability by key.
   *
   * @param skillKey - Ability key (e.g. "alertness", "occult")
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
   * Resolves the specialties list of a 20th Edition ability or attribute by key.
   *
   * @param key - Attribute or ability key
   * @returns Array of specialty strings
   */
  public getSkillSpecialties(key: string): readonly string[] {
    const attrMap = this._attributes as unknown as Record<
      string,
      { rating: number; specialties?: readonly string[] }
    >;
    const skillMap = this._skills as unknown as Record<
      string,
      { rating: number; specialties?: readonly string[] }
    >;
    return skillMap[key]?.specialties ?? attrMap[key]?.specialties ?? [];
  }

  /**
   * Builds a 20th Edition dice pool from character traits, automatically applying
   * the character's current wound penalty unless `includeWoundPenalty` is false.
   *
   * @param options - Selected attribute, ability, modifier, and wound penalty flag
   * @returns Calculated pool (minimum 1), breakdown strings, and woundPenalty
   */
  public buildTraitPool(options: {
    attribute?: string;
    skill?: string;
    modifier?: number;
    includeWoundPenalty?: boolean;
    resolvedSheet?: ResolvedCharacterSheet;
  }): {
    pool: number;
    breakdown: string[];
    woundPenalty: Wod20WoundPenalty;
  } {
    const breakdown: string[] = [];
    let total = 0;

    const formatLabel = (key: string): string => {
      const spaced = key.replace(/([A-Z])/g, " $1");
      return spaced.charAt(0).toUpperCase() + spaced.slice(1);
    };

    const effectEngine = options.resolvedSheet
      ? new EffectResolutionEngine()
      : undefined;

    if (options.attribute) {
      const rating =
        effectEngine && options.resolvedSheet
          ? effectEngine.getEffectiveStatValue(
              options.resolvedSheet,
              `attribute.${options.attribute}`
            )
          : this.getAttributeRating(options.attribute);
      total += rating;
      breakdown.push(`${formatLabel(options.attribute)} (${rating})`);
    }

    if (options.skill) {
      const rating =
        effectEngine && options.resolvedSheet
          ? effectEngine.getEffectiveStatValue(
              options.resolvedSheet,
              `skill.${options.skill}`
            )
          : this.getSkillRating(options.skill);
      total += rating;
      breakdown.push(`${formatLabel(options.skill)} (${rating})`);
    }

    const mod = options.modifier ?? 0;
    if (mod !== 0) {
      total += mod;
      breakdown.push(`Mod (${mod > 0 ? `+${mod}` : mod})`);
    }

    const woundPenalty = this.getWoundPenalty();
    if (
      options.includeWoundPenalty !== false &&
      woundPenalty.penalty < 0 &&
      !woundPenalty.incapacitated
    ) {
      total += woundPenalty.penalty;
      breakdown.push(`${woundPenalty.label}`);
    }

    return {
      pool: Math.max(1, total),
      breakdown,
      woundPenalty,
    };
  }

  /**
   * Rolls 20th Anniversary Edition Initiative (`1d10 + Dexterity + Wits + modifier`).
   *
   * @param diceService - Core Wod20DiceService instance
   * @param extraModifier - Optional additional initiative modifier
   * @returns Wod20InitiativeResult
   */
  public rollInitiative(
    diceService: Wod20DiceService,
    extraModifier = 0
  ): Wod20InitiativeResult {
    const dex = this.getAttributeRating("dexterity") || 2;
    const wits = this.getAttributeRating("wits") || 2;
    const woundPenalty = this.getWoundPenalty();
    const penaltyMod =
      !woundPenalty.incapacitated && woundPenalty.penalty < 0
        ? woundPenalty.penalty
        : 0;

    return diceService.rollInitiative({
      dexPlusWits: dex + wits,
      modifier: extraModifier + penaltyMod,
    });
  }

  // ============================================================================
  // Serialization
  // ============================================================================

  override toData(): Character20thData {
    return {
      ...super.toData(),
      experience: {
        current: this._experience.current,
        total: this._experience.total,
      },
      health: {
        total: this._health.total,
        bashing: this._health.bashing,
        lethal: this._health.lethal,
        aggravated: this._health.aggravated,
      },
      willpower: {
        total: this._willpower.total,
        current: this._willpower.current,
      },
      attributes: this._attributes,
      skills: this._skills,
      activeEffects: [...this._activeEffects],
    };
  }
}
