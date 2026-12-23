import { SpecialRollService } from "@realm/core";
import { DiceRollerType } from "@realm/common";
import type {
  CharacterData,
  ICharacterRepository,
  Snowflake,
} from "@realm/common";
import {
  formatV5DiceTray,
  getSplatEmoji,
  renderEngine,
  type NormalizedRenderEnvelope,
  type RollResultCardProps,
} from "../../../ui";
import {
  RollSessionStateDataSchema,
  SpecialRollType,
  type RollSessionStateData,
} from "../roll-session.definitions";
import {
  CharacterRepository,
  InteractionSessionRepository,
} from "@realm/repositories";
import { RollBuilderRecipe } from "../roll.recipes";
import {
  formatPoolFormulaLine,
  formatRollTitle,
} from "./roll-card-builder.util";
import type { AdHocSpecialParams } from "./execute-special-roll.types";

export type { AdHocSpecialParams };

/**
 * Action handler for executing tabletop special checks and character domain mutations.
 */
export class ExecuteSpecialRollAction {
  private readonly specialService: SpecialRollService;
  private readonly characterRepo: ICharacterRepository;
  private readonly sessionRepo: InteractionSessionRepository;

  /**
   * Initializes the special roll action handler.
   */
  constructor(
    specialService?: SpecialRollService,
    characterRepo?: ICharacterRepository,
    sessionRepo?: InteractionSessionRepository
  ) {
    this.specialService = specialService ?? new SpecialRollService();
    this.characterRepo = characterRepo ?? new CharacterRepository();
    this.sessionRepo = sessionRepo ?? new InteractionSessionRepository();
  }

  /**
   * Executes a special roll and produces the ephemeral + public broadcast envelope.
   */
  public async execute(
    sessionId: Snowflake,
    state: RollSessionStateData,
    specialType: SpecialRollType,
    character?: CharacterData,
    adHocParams?: AdHocSpecialParams
  ): Promise<NormalizedRenderEnvelope> {
    let updatedCharacter = character;
    const nextState: RollSessionStateData = {
      ...state,
      canWillpowerReroll: false,
      canRageWillpowerReroll: false,
      canBrutalGain: false,
      canChooseFate: false,
    };

    const splatIcon = updatedCharacter
      ? getSplatEmoji(updatedCharacter.splat)
      : "🎲";
    let publicRollBroadcast = "";
    let rollResultCard: RollResultCardProps | undefined;

    switch (specialType) {
      case SpecialRollType.RouseCheck:
      case SpecialRollType.RouseReroll: {
        const reroll =
          specialType === SpecialRollType.RouseReroll ||
          Boolean(state.rouseCheckReroll);
        const res = this.specialService.executeRouseCheck({
          character: updatedCharacter,
          currentHunger: state.secondaryDice,
          reroll,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }
        if (res.updatedSecondaryValue !== undefined) {
          nextState.secondaryDice = res.updatedSecondaryValue;
        }

        const tray = formatV5DiceTray([], res.dice);
        const hungerLine =
          !res.passed && res.updatedSecondaryValue !== undefined
            ? `\n↳ Hunger Increased → ${res.updatedSecondaryValue}/5`
            : "";
        const summary = res.passed
          ? `✅ **Success!** Hunger remains at **${res.updatedSecondaryValue ?? state.secondaryDice}/5**.`
          : `🩸 **Failed!**${hungerLine}`;

        nextState.lastActionBanner = summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Rouse Check${reroll ? " (Discipline Reroll)" : ""}\n` +
          `${tray}  \`[${res.dice.join(", ")}]\`\n${summary}`;

        rollResultCard = {
          diceTray: tray,
          accentColor: res.accentColor,
          title: formatRollTitle(
            DiceRollerType.V5,
            `Rouse Check${reroll ? " (Discipline Reroll)" : ""}`
          ),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          poolBreakdown: formatPoolFormulaLine(1, "Rouse Check", 1),
          resultSummary: summary,
          diceBreakdown: `Die: \`[${res.dice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.MendSuperficial: {
        const res = this.specialService.executeMendSuperficial({
          character: updatedCharacter,
          currentHunger: adHocParams?.currentHunger ?? state.secondaryDice,
          bloodPotency: adHocParams?.bloodPotency,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }
        if (res.updatedSecondaryValue !== undefined) {
          nextState.secondaryDice = res.updatedSecondaryValue;
        }

        const tray =
          res.dice.length > 0 ? formatV5DiceTray([], res.dice) : "🩹";
        const hungerLine =
          !res.passed && res.updatedSecondaryValue !== undefined
            ? `\n↳ Hunger Increased → ${res.updatedSecondaryValue}/5`
            : "";
        const summary = `${res.summary}${hungerLine}`;
        nextState.lastActionBanner = summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Mend Superficial Health\n` +
          (res.dice.length > 0
            ? `${tray}  \`[${res.dice.join(", ")}]\`\n`
            : "") +
          summary;

        rollResultCard = {
          diceTray: tray,
          accentColor: res.accentColor,
          title: formatRollTitle(DiceRollerType.V5, "Mend Superficial Damage"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          resultSummary: summary,
          diceBreakdown:
            res.dice.length > 0
              ? `Rouse Die: \`[${res.dice.join(", ")}]\``
              : undefined,
        };
        break;
      }

      case SpecialRollType.RemorseCheck: {
        const res = this.specialService.executeRemorseCheck({
          character: updatedCharacter,
          humanity: adHocParams?.humanity,
          stains: adHocParams?.stains,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }

        const tray = formatV5DiceTray(res.dice, []);
        nextState.lastActionBanner = res.summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Remorse Check\n` +
          `${tray}  \`[${res.dice.join(", ")}]\`\n${res.summary}`;

        rollResultCard = {
          diceTray: tray,
          accentColor: res.accentColor,
          title: formatRollTitle(DiceRollerType.V5, "Remorse Check"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          poolBreakdown: formatPoolFormulaLine(
            res.dice.length,
            "Humanity Remorse",
            1
          ),
          resultSummary: res.summary,
          diceBreakdown: `Dice (${res.dice.length}): \`[${res.dice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.FrenzyCheck: {
        const diff =
          adHocParams?.difficulty ??
          (state.difficulty > 0 ? state.difficulty : 2);
        const res = this.specialService.executeFrenzyCheck({
          character: updatedCharacter,
          difficulty: diff,
          modifier: adHocParams?.modifier ?? state.modifier,
          humanity: adHocParams?.humanity,
          willpower: adHocParams?.willpower,
        });

        const tray = formatV5DiceTray(res.dice, []);
        nextState.lastActionBanner = res.summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Frenzy Check (Diff ${diff})\n` +
          `${tray}  \`[${res.dice.join(", ")}]\`\n${res.summary}`;

        rollResultCard = {
          diceTray: tray,
          accentColor: res.accentColor,
          title: formatRollTitle(DiceRollerType.V5, "Frenzy Resistance Check"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          poolBreakdown: formatPoolFormulaLine(
            res.dice.length,
            "Frenzy Resistance",
            diff
          ),
          resultSummary: res.summary,
          diceBreakdown: `Pool (${res.dice.length}): \`[${res.dice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.WakeRoll: {
        const res = this.specialService.executeWakeRoll({
          character: updatedCharacter,
          options: adHocParams?.wakeOptions,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }
        if (res.updatedSecondaryValue !== undefined) {
          nextState.secondaryDice = res.updatedSecondaryValue;
        }

        const tray = formatV5DiceTray([], res.dice);
        nextState.lastActionBanner = res.summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Wake / Blush of Life\n` +
          `${tray}  \`[${res.dice.join(", ")}]\`\n${res.summary}`;

        rollResultCard = {
          diceTray: tray,
          accentColor: res.accentColor,
          title: formatRollTitle(DiceRollerType.V5, "Wake / Blush of Life"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          resultSummary: res.summary,
          diceBreakdown: `Rouse Die: \`[${res.dice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.ResonanceRoll: {
        const res = this.specialService.executeResonance();
        const msg = `🩸 **Resonance:** ${res.resonance}\n*${res.description}*`;
        nextState.lastActionBanner = `🩸 Rolled **${res.die}** → **${res.resonance}**!`;
        publicRollBroadcast = `## 🩸 Blood Resonance Roll (d10 = ${res.die})\n${msg}`;

        rollResultCard = {
          diceTray: "🩸",
          accentColor: 0x9b59b6,
          title: formatRollTitle(
            DiceRollerType.V5,
            `Blood Resonance (d10 = ${res.die})`
          ),
          authorLine: state.rollerName,
          resultSummary: msg,
        };
        break;
      }

      case SpecialRollType.CompulsionRoll: {
        const die = Math.floor(Math.random() * 10) + 1;
        const compulsions: Record<number, string> = {
          1: "Hunger (Vampire must feed immediately or take 2 Superficial Willpower damage)",
          2: "Dominance (Must assert physical or social dominance over another)",
          3: "Harm's Way (Must protect those under their charge or domain)",
          4: "Paranoia (Cannot trust anyone, secrets must be kept)",
          5: "Predator's Urge (Must stalk and hunt prey)",
          6: "Arrogance (Cannot admit failure or show weakness)",
          7: "Obsession (Fixed completely on immediate task)",
          8: "Vengeance (Must retaliate against any slight)",
          9: "Morbid Fascination (Fixated on death, blood, or decay)",
          10: "Territorial (Must defend territory from intrusion)",
        };
        const text = compulsions[die] ?? "Hunger";
        nextState.lastActionBanner = `😈 Rolled **${die}** → Compulsion: **${text.split(" ")[0]}**!`;
        publicRollBroadcast = `## 😈 ${state.rollerName} — Clan Compulsion Roll (d10 = ${die})\n**${text}**`;

        rollResultCard = {
          diceTray: "😈",
          accentColor: 0xe74c3c,
          title: formatRollTitle(DiceRollerType.V5, "Clan Compulsion"),
          authorLine: state.rollerName,
          resultSummary: `**Compulsion:** ${text}`,
        };
        break;
      }

      case SpecialRollType.RageCheck: {
        const res = this.specialService.executeWerewolfRage({
          character: updatedCharacter,
          currentRage: state.secondaryDice,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }
        if (res.updatedSecondaryValue !== undefined) {
          nextState.secondaryDice = res.updatedSecondaryValue;
        }

        nextState.lastActionBanner = res.summary;
        publicRollBroadcast =
          `## ${splatIcon} ${state.rollerName} — Rage Check\n` +
          `\`[${res.dice.join(", ")}]\`\n${res.summary}`;

        rollResultCard = {
          diceTray: "🐺",
          accentColor: res.accentColor,
          title: formatRollTitle(DiceRollerType.W5, "Rage Check"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          poolBreakdown: formatPoolFormulaLine(1, "Rage Check", 1),
          resultSummary: res.summary,
          diceBreakdown: `Rage Die: \`[${res.dice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.DoubleRageCheck: {
        const res1 = this.specialService.executeWerewolfRage({
          character: updatedCharacter,
          currentRage: state.secondaryDice,
        });
        const intermediate = res1.updatedCharacter ?? updatedCharacter;
        const res2 = this.specialService.executeWerewolfRage({
          character: intermediate,
          currentRage: res1.updatedSecondaryValue ?? state.secondaryDice,
        });

        if (res2.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res2.updatedCharacter
          );
        }
        if (res2.updatedSecondaryValue !== undefined) {
          nextState.secondaryDice = res2.updatedSecondaryValue;
        }

        const allDice = [...res1.dice, ...res2.dice];
        const summary = `Rolled 2 Rage dice: \`[${allDice.join(", ")}]\` → Rage is now **${nextState.secondaryDice}/5**`;
        nextState.lastActionBanner = summary;
        publicRollBroadcast = `## ${splatIcon} ${state.rollerName} — Double Rage Check\n${summary}`;

        rollResultCard = {
          diceTray: "🐺🐺",
          accentColor: res2.accentColor,
          title: formatRollTitle(DiceRollerType.W5, "Double Rage Check"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          poolBreakdown: formatPoolFormulaLine(2, "Double Rage Check", 1),
          resultSummary: summary,
          diceBreakdown: `Rage Dice: \`[${allDice.join(", ")}]\``,
        };
        break;
      }

      case SpecialRollType.RiteRoll: {
        nextState.lastActionBanner =
          "🔥 Configured Rite Roll with participant bonus.";
        publicRollBroadcast = `## ${splatIcon} ${state.rollerName} — Prepared Rite Roll`;
        break;
      }

      case SpecialRollType.InitiativeRoll: {
        const roll = Math.floor(Math.random() * 10) + 1;
        const summary = `Rolled 1d10 initiative: **${roll}**`;
        nextState.lastActionBanner = `⚡ Initiative: **${roll}**`;
        publicRollBroadcast = `## ⚡ ${state.rollerName} — Initiative: **${roll}**`;

        rollResultCard = {
          diceTray: "⚡",
          accentColor: 0x3498db,
          title: formatRollTitle(state.rollerType, "Initiative Roll"),
          authorLine: state.rollerName,
          poolBreakdown: formatPoolFormulaLine(1, "Initiative Roll", 0),
          resultSummary: summary,
          diceBreakdown: `1d10: \`[${roll}]\``,
        };
        break;
      }

      case SpecialRollType.HunterOverreach: {
        const res = this.specialService.executeHunterOverreach({
          character: updatedCharacter,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }

        nextState.lastActionBanner = res.summary;
        publicRollBroadcast = `## ⚠️ ${state.rollerName} — Hunter Overreach\n${res.summary}`;

        rollResultCard = {
          diceTray: "⚠️",
          accentColor: res.accentColor,
          title: formatRollTitle(state.rollerType, "Hunter Overreach"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          resultSummary: res.summary,
        };
        break;
      }

      case SpecialRollType.HunterDespair: {
        const res = this.specialService.executeHunterDespair({
          character: updatedCharacter,
        });

        if (res.updatedCharacter) {
          updatedCharacter = await this.characterRepo.update(
            res.updatedCharacter
          );
        }

        nextState.lastActionBanner = res.summary;
        publicRollBroadcast = `## 🕯️ ${state.rollerName} — Recover from Despair\n${res.summary}`;

        rollResultCard = {
          diceTray: "🕯️",
          accentColor: res.accentColor,
          title: formatRollTitle(state.rollerType, "Despair Recovery"),
          authorLine: `${splatIcon} ${state.rollerName}`,
          thumbnailUrl: updatedCharacter?.avatarUrl ?? undefined,
          resultSummary: res.summary,
        };
        break;
      }

      default:
        break;
    }

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );

    return renderEngine.build(RollBuilderRecipe, {
      sessionId: updatedSession.id,
      state: updatedSession.state,
      character: updatedCharacter,
      effectivePool: 1,
      publicRollBroadcast,
      rollResultCard,
    });
  }
}
