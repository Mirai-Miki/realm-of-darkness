import {
  Character20th,
  Character5th,
  CharacterFactory,
  UnifiedRollService,
} from "@realm/core";
import { Splat, UserError } from "@realm/common";
import type {
  CharacterData,
  ICharacterRepository,
  Snowflake,
} from "@realm/common";
import type { Hunter5th, Werewolf5th } from "@realm/core";
import { renderEngine, type NormalizedRenderEnvelope } from "../../../ui";
import {
  RollControl,
  RollSessionStateDataSchema,
  type RollSessionStateData,
} from "../roll-session.definitions";
import {
  CharacterRepository,
  InteractionSessionRepository,
} from "@realm/repositories";
import { RollResultRecipe } from "../roll.recipes";
import {
  buildCardFromState,
  formatOutcomeText,
} from "./roll-card-builder.util";

/**
 * Action handler for executing Willpower rerolls and selective dice rerolls.
 */
export class ExecuteRerollAction {
  private readonly rollService: UnifiedRollService;
  private readonly characterRepo: ICharacterRepository;
  private readonly sessionRepo: InteractionSessionRepository;

  /**
   * Initializes the reroll action handler.
   */
  constructor(
    rollService?: UnifiedRollService,
    characterRepo?: ICharacterRepository,
    sessionRepo?: InteractionSessionRepository
  ) {
    this.rollService = rollService ?? new UnifiedRollService();
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
  }

  /**
   * Spends 1 Superficial or Temporary Willpower on a character if available.
   */
  public async spendWillpower(
    character?: CharacterData
  ): Promise<CharacterData | undefined> {
    if (!character) return undefined;

    const entity = CharacterFactory.create(character);
    if (entity instanceof Character5th) {
      entity.takeWillpowerDamage({ superficial: 1 });
      return this.characterRepo.update(entity.toData());
    } else if (entity instanceof Character20th) {
      entity.spendWillpower(1);
      return this.characterRepo.update(entity.toData());
    }
    return character;
  }

  /**
   * Executes a selective dice reroll from the multi-select dropdown.
   */
  public async executeSelective(
    sessionId: Snowflake,
    state: RollSessionStateData,
    values: string[],
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const currentRerollCount = state.rerollCount ?? 0;
    if (currentRerollCount >= 3) {
      throw new UserError(
        "Maximum number of rerolls (3) has already been reached for this roll."
      );
    }
    const nextRerollCount = currentRerollCount + 1;

    const updatedCharacter = await this.spendWillpower(character);

    const selectedNormalIndices: number[] = [];
    const selectedSecondaryIndices: number[] = [];

    for (const val of values) {
      const [type, idxStr] = val.split(":");
      const idx = Number.parseInt(idxStr ?? "0", 10);
      if (type === "normal") {
        selectedNormalIndices.push(idx);
      } else if (type === "secondary") {
        selectedSecondaryIndices.push(idx);
      }
    }

    const rerollRes = this.rollService.reroll({
      rollerType: state.rollerType,
      normalDice: state.lastNormalDice,
      secondaryDice: state.lastSecondaryDice,
      difficulty: state.difficulty,
      selectedNormalIndices,
      selectedSecondaryIndices,
    });

    const diffParts: string[] = [];
    if (selectedNormalIndices.length > 0) {
      diffParts.push(
        `\`[${rerollRes.originalSelectedNormal.join(", ")}]\` ➔ \`[${rerollRes.newSelectedNormal.join(", ")}]\``
      );
    }
    if (selectedSecondaryIndices.length > 0) {
      diffParts.push(
        `Hunger: \`[${rerollRes.originalSelectedSecondary.join(", ")}]\` ➔ \`[${rerollRes.newSelectedSecondary.join(", ")}]\``
      );
    }

    const singleDiff = `**Reroll #${nextRerollCount}:** ${diffParts.join(" | ")}`;
    const history = [...(state.rerollHistory ?? []), singleDiff];
    const fullDiffText = history.join("\n");

    const totalRerolled =
      selectedNormalIndices.length + selectedSecondaryIndices.length;
    const prevHungerCount = state.totalHungerRerolled ?? 0;
    const newTotalHungerCount =
      prevHungerCount + selectedSecondaryIndices.length;
    const hungerWarning =
      newTotalHungerCount > 0
        ? `⚠️ **Hunger Reroll:** ${newTotalHungerCount} Hunger ${newTotalHungerCount === 1 ? "die was" : "dice were"} rerolled!`
        : undefined;

    const nextState: RollSessionStateData = {
      ...state,
      lastNormalDice: [...rerollRes.newNormalDice],
      lastSecondaryDice: [...rerollRes.newSecondaryDice],
      lastTotalSuccesses: rerollRes.successes,
      lastOutcomeType: rerollRes.resultType,
      lastMargin: rerollRes.margin,
      rerollCount: nextRerollCount,
      rerollHistory: history,
      totalHungerRerolled: newTotalHungerCount,
      canWillpowerReroll: true,
      canRageWillpowerReroll: false,
      showSelectRerollMenu: false,
      rerollDiffText: fullDiffText,
      rerollHungerWarning: hungerWarning,
      lastActionBanner: `Selective Reroll #${nextRerollCount} (${totalRerolled} dice) → **${rerollRes.successes} Successes (${formatOutcomeText(rerollRes.resultType)})**!`,
    };

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );

    const card = buildCardFromState({
      sessionId: updatedSession.id,
      state: updatedSession.state,
      character: updatedCharacter,
    });

    return renderEngine.build(RollResultRecipe, {
      sessionId: updatedSession.id,
      state: updatedSession.state,
      rollResultCard: card,
      ephemeral: false,
    });
  }

  /**
   * Executes a standard Willpower 3-die reroll.
   */
  public async executeStandardWillpower(
    sessionId: Snowflake,
    state: RollSessionStateData,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    if ((state.lastNormalDice?.length ?? 0) === 0) {
      throw new UserError(
        "Only hunger dice are present. Please use Select Reroll to choose specific dice."
      );
    }

    const candidates: number[] = [];
    state.lastNormalDice.forEach((val, idx) => {
      if (val < 6) candidates.push(idx);
    });

    // If no failed dice (< 6), fallback to lowest non-critical dice (< 10) to fish for crits
    if (candidates.length === 0) {
      state.lastNormalDice.forEach((val, idx) => {
        if (val < 10) candidates.push(idx);
      });
    }

    const selectedNormal = candidates.slice(0, 3);

    return this.executeSelective(
      sessionId,
      state,
      selectedNormal.map((idx) => `normal:${idx}:${state.lastNormalDice[idx]}`),
      character
    );
  }

  /**
   * Resolves Werewolf Brutal Gain (+4 successes, adds 1 Rage).
   */
  public async executeBrutalGain(
    sessionId: Snowflake,
    state: RollSessionStateData,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    let updatedCharacter = character;
    if (updatedCharacter && updatedCharacter.splat === Splat.Werewolf5th) {
      const w5 = CharacterFactory.create(updatedCharacter) as Werewolf5th;
      w5.increaseRage(1);
      updatedCharacter = await this.characterRepo.update(w5.toData());
    }

    const nextState: RollSessionStateData = {
      ...state,
      lastTotalSuccesses: state.lastTotalSuccesses + 4,
      canBrutalGain: false,
      lastActionBanner:
        "🐺 **Brutal Gain Applied:** +4 Successes added! (+1 Rage gained)",
    };

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );

    const card = buildCardFromState({
      sessionId: updatedSession.id,
      state: updatedSession.state,
      character: updatedCharacter,
    });

    return renderEngine.build(RollResultRecipe, {
      sessionId: updatedSession.id,
      state: updatedSession.state,
      rollResultCard: card,
      ephemeral: false,
    });
  }

  /**
   * Executes post-roll actions including Willpower rerolls, Brutal Gain, and Hunter Fate choices.
   */
  public async executePostRollAction(
    sessionId: Snowflake,
    state: RollSessionStateData,
    control: RollControl,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    if (control === RollControl.WillpowerReroll) {
      return this.executeStandardWillpower(sessionId, state, character);
    }
    if (control === RollControl.RageWillpowerReroll) {
      const candidates: number[] = [];
      state.lastSecondaryDice.forEach((val, idx) => {
        if (val >= 3 && val <= 5) candidates.push(idx);
      });
      const selected = candidates.slice(0, 3);
      return this.executeSelective(
        sessionId,
        state,
        selected.map(
          (idx) => `secondary:${idx}:${state.lastSecondaryDice[idx]}`
        ),
        character
      );
    }
    if (control === RollControl.ApplyBrutalGain) {
      return this.executeBrutalGain(sessionId, state, character);
    }
    if (
      control === RollControl.ResolveOverreach ||
      control === RollControl.ResolveDespair
    ) {
      return this.executeHunterFate(
        sessionId,
        state,
        control === RollControl.ResolveOverreach,
        character
      );
    }
    throw new Error(`Unsupported post-roll action control: ${control}`);
  }

  /**
   * Resolves Hunter Overreach or Despair choice.
   */
  private async executeHunterFate(
    sessionId: Snowflake,
    state: RollSessionStateData,
    isOverreach: boolean,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    let updatedCharacter = character;
    if (updatedCharacter && updatedCharacter.splat === Splat.Hunter5th) {
      const h5 = CharacterFactory.create(updatedCharacter) as Hunter5th;
      if (isOverreach) {
        h5.increaseDanger(1);
      } else {
        h5.setDespair(true);
      }
      updatedCharacter = await this.characterRepo.update(h5.toData());
    }

    const nextState: RollSessionStateData = {
      ...state,
      canChooseFate: false,
      lastOutcomeType: isOverreach ? "SUCCESS" : "FAILURE",
      lastActionBanner: isOverreach
        ? "⚠️ Chose **Overreach**! Roll succeeds, **Danger increased by +1**."
        : "🌑 Chose **Despair**! Roll fails and Hunter enters **Despair**.",
    };

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );

    const card = buildCardFromState({
      sessionId: updatedSession.id,
      state: updatedSession.state,
      character: updatedCharacter,
    });

    return renderEngine.build(RollResultRecipe, {
      sessionId: updatedSession.id,
      state: updatedSession.state,
      rollResultCard: card,
      ephemeral: false,
    });
  }
}
