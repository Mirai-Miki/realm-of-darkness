import {
  Character20th,
  Character5th,
  CharacterFactory,
  UnifiedRollService,
  V5DiceService,
  getBloodSurgeDice,
} from "@realm/core";
import { DiceRollerType, Splat } from "@realm/common";
import type {
  CharacterData,
  ICharacterRepository,
  IEffectDefinitionProvider,
  Snowflake,
} from "@realm/common";
import type { Changeling20th, Vampire5th } from "@realm/core";
import {
  formatRollTraitLabel,
  getSplatEmoji,
  renderEngine,
  type NormalizedRenderEnvelope,
} from "../../../ui";
import {
  RollSessionStateDataSchema,
  type RollSessionStateData,
} from "../roll-session.definitions";
import {
  CharacterRepository,
  InteractionSessionRepository,
} from "@realm/repositories";
import { RollBuilderRecipe } from "../roll.recipes";
import {
  buildRollResultCard,
  formatDiceLine,
  formatOutcomeText,
  formatPoolFormulaLine,
  formatRollTitle,
  formatTrayForRoller,
} from "./roll-card-builder.util";
import {
  applyEffectivePoolAdjustment,
  applyPostRollEffects,
  evaluateRollEffects,
} from "./roll-effects.util";

/**
 * Action handler for calculating, executing, and broadcasting standard dice pool rolls.
 */
export class ExecuteMainRollAction {
  private readonly rollService: UnifiedRollService;
  private readonly characterRepo: ICharacterRepository;
  private readonly sessionRepo: InteractionSessionRepository;
  private readonly effectProvider?: IEffectDefinitionProvider;

  /**
   * Initializes the main roll action handler.
   */
  constructor(
    rollService?: UnifiedRollService,
    characterRepo?: ICharacterRepository,
    sessionRepo?: InteractionSessionRepository,
    effectProvider?: IEffectDefinitionProvider
  ) {
    this.rollService = rollService ?? new UnifiedRollService();
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
    this.effectProvider = effectProvider;
  }

  /**
   * Calculates the total effective pool size taking attributes, skills, surges, and modifiers into account.
   */
  public calculateEffectivePool(
    state: RollSessionStateData,
    character?: CharacterData
  ): number {
    let base = state.basePool;

    if (
      character &&
      ((state.selectedTraits && state.selectedTraits.length > 0) ||
        state.selectedAttribute ||
        state.selectedSkill)
    ) {
      const entity = CharacterFactory.create(character);
      if (entity instanceof Character5th) {
        const traits =
          state.selectedTraits && state.selectedTraits.length > 0
            ? state.selectedTraits
            : ([state.selectedAttribute, state.selectedSkill].filter(
                Boolean
              ) as string[]);
        base = entity.buildCustomTraitPool({
          traits,
          modifier: 0,
        }).pool;
      } else if (entity instanceof Character20th) {
        base = entity.buildTraitPool({
          attribute: state.selectedAttribute,
          skill: state.selectedSkill,
          modifier: 0,
        }).pool;
      }
    }

    let surgeBonus = 0;
    if (state.bloodSurge) {
      if (character && character.splat === Splat.Vampire5th) {
        surgeBonus = getBloodSurgeDice(character.bloodPotency);
      } else if (state.rollerType === DiceRollerType.W5) {
        surgeBonus = 4;
      } else if (state.rollerType === DiceRollerType.H5) {
        surgeBonus = 0;
      } else {
        surgeBonus = 2;
      }
    }

    const total =
      base + surgeBonus + state.trainedParticipants + state.modifier;
    return Math.max(1, Math.min(50, total));
  }

  /**
   * Formats the trait formula breakdown string (e.g. `Strength (3) + Brawl (4) + Blood Surge (+2)`).
   */
  public formatPoolBreakdown(
    state: RollSessionStateData,
    character?: CharacterData
  ): string | undefined {
    const parts: string[] = [];

    if (character && state.selectedTraits && state.selectedTraits.length > 0) {
      const entity = CharacterFactory.create(character);
      for (const traitKey of state.selectedTraits) {
        const label = formatRollTraitLabel(traitKey);
        let rating: number | undefined;
        if (entity instanceof Character5th) {
          rating = entity.getTraitRating(traitKey);
        }
        parts.push(rating !== undefined ? `${label} (${rating})` : label);
      }
    } else if (character) {
      const attrs = character.attributes as Record<string, unknown> | undefined;
      const skills = character.skills as Record<string, unknown> | undefined;

      if (state.selectedAttribute && attrs) {
        const rawAttr =
          attrs[state.selectedAttribute] ??
          attrs[state.selectedAttribute.toLowerCase()];
        const attrVal = typeof rawAttr === "number" ? rawAttr : undefined;
        const label = formatRollTraitLabel(state.selectedAttribute);
        parts.push(attrVal !== undefined ? `${label} (${attrVal})` : label);
      }
      if (state.selectedSkill && skills) {
        const rawSkill =
          skills[state.selectedSkill] ??
          skills[state.selectedSkill.toLowerCase()];
        let skillVal: number | undefined;
        if (typeof rawSkill === "number") {
          skillVal = rawSkill;
        } else if (
          typeof rawSkill === "object" &&
          rawSkill !== null &&
          "rating" in rawSkill &&
          typeof rawSkill.rating === "number"
        ) {
          skillVal = rawSkill.rating;
        }
        const label = formatRollTraitLabel(state.selectedSkill);
        parts.push(skillVal !== undefined ? `${label} (${skillVal})` : label);
      }
    } else {
      if (state.selectedAttribute) {
        parts.push(formatRollTraitLabel(state.selectedAttribute));
      }
      if (state.selectedSkill) {
        parts.push(formatRollTraitLabel(state.selectedSkill));
      }
    }

    if (state.bloodSurge) {
      if (state.rollerType === DiceRollerType.W5) {
        parts.push("Crinos (+4)");
      } else if (state.rollerType === DiceRollerType.H5) {
        // Desperation dice are tracked via secondary dice, not flat pool bonus
      } else {
        const bonus =
          character && character.splat === Splat.Vampire5th
            ? getBloodSurgeDice(character.bloodPotency)
            : 2;
        parts.push(`Blood Surge (+${bonus})`);
      }
    }

    if (state.modifier) {
      parts.push(
        `Modifier (${state.modifier > 0 ? `+${state.modifier}` : state.modifier})`
      );
    }

    if (state.specialty) {
      parts.push("Specialty Active");
    }

    return parts.length > 0 ? parts.join(" + ") : undefined;
  }

  /**
   * Executes the full roll pipeline and produces the render envelope.
   */
  public async execute(
    sessionId: Snowflake,
    state: RollSessionStateData,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const { resolvedSheet, rollEval, traits } = await evaluateRollEffects(
      state,
      character,
      this.effectProvider
    );

    const baseCalculatedPool = this.calculateEffectivePool(state, character);
    const effectivePool = applyEffectivePoolAdjustment(
      state,
      character,
      baseCalculatedPool,
      traits,
      resolvedSheet,
      rollEval
    );

    const effectiveDifficulty = rollEval
      ? Math.max(1, state.difficulty + rollEval.difficultyDelta)
      : state.difficulty;

    let updatedCharacter = character;
    const rouseNotes: string[] = [];
    let wpNote = "";

    // 1. In V5, resolve Hunger for this roll from initial pre-surge state
    let rollHunger = state.secondaryDice;
    let vampireEntity: Vampire5th | undefined;

    if (
      state.rollerType === DiceRollerType.V5 &&
      character &&
      character.splat === Splat.Vampire5th
    ) {
      vampireEntity = CharacterFactory.create(character) as Vampire5th;
      rollHunger = vampireEntity.hunger;
    }

    // 2. Perform Vampire Blood Surge Rouse Check (timing: Hunger applied AFTER roll)
    if (vampireEntity && state.bloodSurge) {
      const v5Dice = new V5DiceService();
      const rouse = vampireEntity.performRouseCheck(
        v5Dice,
        state.bloodSurgeReroll
      );
      const dieText = rouse.check.rerollDie
        ? `[${rouse.check.die}, ${rouse.check.rerollDie}]`
        : `[${rouse.check.die}]`;
      const note = rouse.check.passed
        ? `🩸 *Blood Surge Rouse Check Succeeded (\`${dieText}\`)*`
        : `🩸 *Blood Surge Rouse Check Failed (\`${dieText}\`)*\n↳ Hunger Increased → ${rouse.hungerAfter}/5`;
      rouseNotes.push(note);
    }

    // 3. Perform Vampire Additional Rouse Check (Discipline / Power)
    if (vampireEntity && state.rouseCheck) {
      const v5Dice = new V5DiceService();
      const rouse = vampireEntity.performRouseCheck(
        v5Dice,
        state.rouseCheckReroll
      );
      const dieText = rouse.check.rerollDie
        ? `[${rouse.check.die}, ${rouse.check.rerollDie}]`
        : `[${rouse.check.die}]`;
      const note = rouse.check.passed
        ? `🔥 *Rouse Check Succeeded (\`${dieText}\`)*`
        : `🔥 *Rouse Check Failed (\`${dieText}\`)*\n↳ Hunger Increased → ${rouse.hungerAfter}/5`;
      rouseNotes.push(note);
    }

    // 4. Ad-Hoc Vampire Blood Surge & Rouse Check
    if (!vampireEntity && state.rollerType === DiceRollerType.V5) {
      if (state.bloodSurge) {
        const v5Dice = new V5DiceService();
        const check = v5Dice.rouseCheck({ reroll: state.bloodSurgeReroll });
        const dieText =
          check.rerollDie !== undefined
            ? `[${check.die}, ${check.rerollDie}]`
            : `[${check.die}]`;
        const hungerBefore = rollHunger;
        const hungerAfter = check.passed
          ? hungerBefore
          : Math.min(5, hungerBefore + 1);
        rollHunger = hungerAfter;
        const note = check.passed
          ? `🩸 *Blood Surge Rouse Check Succeeded (\`${dieText}\`)*`
          : `🩸 *Blood Surge Rouse Check Failed (\`${dieText}\`)*\n↳ Hunger Increased → ${hungerAfter}/5`;
        rouseNotes.push(note);
      }
      if (state.rouseCheck) {
        const v5Dice = new V5DiceService();
        const check = v5Dice.rouseCheck({ reroll: state.rouseCheckReroll });
        const dieText =
          check.rerollDie !== undefined
            ? `[${check.die}, ${check.rerollDie}]`
            : `[${check.die}]`;
        const hungerBefore = rollHunger;
        const hungerAfter = check.passed
          ? hungerBefore
          : Math.min(5, hungerBefore + 1);
        rollHunger = hungerAfter;
        const note = check.passed
          ? `🔥 *Rouse Check Succeeded (\`${dieText}\`)*`
          : `🔥 *Rouse Check Failed (\`${dieText}\`)*\n↳ Hunger Increased → ${hungerAfter}/5`;
        rouseNotes.push(note);
      }
    }

    // Handle WoD20 Willpower auto-success spend
    if (
      state.rollerType === DiceRollerType.Wod20 &&
      state.willpowerAutoSuccess &&
      updatedCharacter &&
      "current" in updatedCharacter.willpower &&
      updatedCharacter.willpower.current > 0
    ) {
      const entity = CharacterFactory.create(updatedCharacter);
      if (entity instanceof Character20th) {
        entity.spendWillpower(1);
        const wpCurrent = entity.willpower.current;
        const wpTotal = entity.willpower.total;
        updatedCharacter = await this.characterRepo.update(entity.toData());
        wpNote = `🧠 *Spent 1 Temporary Willpower for +1 Automatic Success (remaining: ${wpCurrent}/${wpTotal})*`;
      }
    }

    const traitParts = this.formatPoolBreakdown(state, updatedCharacter);
    const effectParts =
      rollEval && rollEval.breakdown.length > 0
        ? rollEval.breakdown.join(" + ")
        : undefined;
    const combinedBreakdown = [traitParts, effectParts]
      .filter(Boolean)
      .join(" + ");
    const poolFormula = formatPoolFormulaLine(
      effectivePool,
      combinedBreakdown || undefined,
      effectiveDifficulty,
      state.rollerType === DiceRollerType.General
        ? state.generalSides
        : undefined
    );

    const effectiveSecondary =
      state.rollerType === DiceRollerType.H5 && !state.bloodSurge
        ? 0
        : Math.max(0, rollHunger + (rollEval?.secondaryDiceDelta ?? 0));

    // Roll using pre-surge Hunger as per V5 Corebook p. 213
    const rollResult = this.rollService.roll({
      rollerType: state.rollerType,
      effectivePool,
      secondaryDice: effectiveSecondary,
      difficulty: effectiveDifficulty,
      specialty: state.specialty || Boolean(rollEval?.flags.grantSpecialty),
      roteAction: state.roteAction || Boolean(rollEval?.flags.forceRote),
      explodeThreshold:
        rollEval?.explodeThresholdOverride ?? state.explodeThreshold,
      trainedParticipants: state.trainedParticipants,
      generalSides: state.generalSides,
    });

    // Apply effect-driven automatic successes without mutating base dice trays
    if (rollEval && rollEval.autoSuccesses !== 0) {
      rollResult.successes = Math.max(
        0,
        rollResult.successes + rollEval.autoSuccesses
      );
      rollResult.margin = rollResult.successes - effectiveDifficulty;
    }

    // 4. Update vampire Hunger in DB AFTER the roll has resolved
    if (vampireEntity && (state.bloodSurge || state.rouseCheck)) {
      updatedCharacter = await this.characterRepo.update(
        vampireEntity.toData()
      );
    }

    // 5. Evaluate post-roll effect triggers & consume `uses`-based effects
    if (updatedCharacter && resolvedSheet && rollEval) {
      const postEffects = await applyPostRollEffects({
        rollResult,
        state,
        character: updatedCharacter,
        resolvedSheet,
        rollEval,
        traits,
        effectProvider: this.effectProvider,
        characterRepo: this.characterRepo,
      });
      updatedCharacter = postEffects.character;
      rouseNotes.push(...postEffects.effectNotes);
    }

    // Handle Changeling20th Nightmare dice
    if (
      state.rollerType === DiceRollerType.Wod20 &&
      updatedCharacter &&
      updatedCharacter.splat === Splat.Changeling20th &&
      rollResult.secondaryDice.length > 0
    ) {
      const c20 = CharacterFactory.create(updatedCharacter) as Changeling20th;
      const gained = c20.applyNightmareRoll(rollResult.secondaryDice);
      if (gained > 0) {
        updatedCharacter = await this.characterRepo.update(c20.toData());
        wpNote +=
          (wpNote ? "\n" : "") +
          `🌙 *Rolled ${gained} ten(s) on Nightmare dice → Temporary Nightmare increased to ${c20.nightmare.temporary}/10!*`;
      }
    }

    const splatIcon = updatedCharacter
      ? getSplatEmoji(updatedCharacter.splat)
      : "🎲";
    const commentSuffix = state.comment ? `\n*Note: ${state.comment}*` : "";
    const tray = formatTrayForRoller(
      rollResult.rollerType,
      rollResult.normalDice,
      rollResult.secondaryDice,
      state.difficulty
    );
    const diceLine = formatDiceLine(
      rollResult.normalDice,
      rollResult.secondaryDice
    );

    const rollTitle = formatRollTitle(state.rollerType, "Dice Roll");

    const specialEffectsNote =
      [...rouseNotes, wpNote].filter(Boolean).join("\n") || undefined;

    const supportsRerolls =
      state.rollerType === DiceRollerType.V5 ||
      state.rollerType === DiceRollerType.W5 ||
      state.rollerType === DiceRollerType.H5 ||
      state.rollerType === DiceRollerType.Wod20;

    const totalDiceRolled =
      rollResult.normalDice.length + rollResult.secondaryDice.length;
    const canWillpowerReroll = supportsRerolls && totalDiceRolled > 0;
    const outcomeText = formatOutcomeText(rollResult.resultType);

    const postRollSecondary = vampireEntity
      ? vampireEntity.hunger
      : rollResult.secondaryDice.length;

    const nextState: RollSessionStateData = {
      ...state,
      secondaryDice: postRollSecondary,
      lastNormalDice: [...rollResult.normalDice],
      lastSecondaryDice: [...rollResult.secondaryDice],
      originalNormalDice: [...rollResult.normalDice],
      originalSecondaryDice: [...rollResult.secondaryDice],
      lastTotalSuccesses: rollResult.successes,
      lastOutcomeType: rollResult.resultType,
      lastMargin: rollResult.margin,
      lastSpecialEffectsNote: specialEffectsNote,
      rerollCount: 0,
      rerollHistory: [],
      totalHungerRerolled: 0,
      canWillpowerReroll,
      canRageWillpowerReroll: Boolean(rollResult.canRageWillpowerReroll),
      canBrutalGain: Boolean(rollResult.canBrutalGain),
      canChooseFate: Boolean(rollResult.canChooseFate),
      lastRollTitle: rollTitle,
      traitFormula: poolFormula,
      rerollDiffText: undefined,
      rerollHungerWarning: undefined,
      showSelectRerollMenu: false,
      lastActionBanner: `🎲 Rolled **${effectivePool}d10** (Diff ${state.difficulty}) → **${rollResult.successes} Successes (${outcomeText})**!`,
    };

    const rollResultCard = buildRollResultCard({
      rollResult,
      title: rollTitle,
      rollerName: state.rollerName,
      character: updatedCharacter,
      difficulty: state.difficulty,
      poolBreakdown: poolFormula,
      diceLine,
      specialEffectsNote,
      comment: state.comment,
      sessionId,
      state: nextState,
    });

    const publicRollBroadcast =
      `## ${splatIcon} ${state.rollerName} — ${state.rollerType.toUpperCase()} Roll (${effectivePool}d10, Diff ${state.difficulty})\n` +
      `${tray}\n` +
      `**${outcomeText}** — **${rollResult.successes} Successes** *(Margin: ${rollResult.margin >= 0 ? `+${rollResult.margin}` : rollResult.margin})*\n` +
      `${diceLine}` +
      (specialEffectsNote ? `\n${specialEffectsNote}` : "") +
      commentSuffix;

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );

    return renderEngine.build(RollBuilderRecipe, {
      sessionId: updatedSession.id,
      state: updatedSession.state,
      character: updatedCharacter,
      effectivePool,
      publicRollBroadcast,
      rollResultCard,
    });
  }
}
