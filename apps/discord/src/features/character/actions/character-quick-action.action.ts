import {
  Character20th,
  Character5th,
  V5DiceService,
  Vampire5th,
  W5DiceService,
  Werewolf5th,
  Wod20DiceService,
} from "@realm/core";
import type { CharacterEntity } from "@realm/core";
import {
  formatV5DiceTray,
  formatW5DiceTray,
  formatWod20DiceTray,
  getSplatEmoji,
  type RollResultCardProps,
} from "../../../ui";
import { CharacterQuickAction } from "../character-session.definitions";

/**
 * Result structure returned by `CharacterQuickActionAction`.
 */
export interface CharacterQuickActionResult {
  /** Ephemeral status banner text */
  bannerText: string;
  /** Optional public broadcast text for roll follow-up */
  publicRollBroadcast?: string;
  /** Optional structured embed card props for roll follow-up */
  rollResultCard?: RollResultCardProps;
}

/**
 * Action handler for performing tabletop quick checks and dice rolls directly from a character sheet.
 */
export class CharacterQuickActionAction {
  private readonly v5Dice: V5DiceService;
  private readonly w5Dice: W5DiceService;
  private readonly wod20Dice: Wod20DiceService;

  /**
   * Initializes the quick action handler with required dice services.
   */
  constructor(
    v5Dice?: V5DiceService,
    w5Dice?: W5DiceService,
    wod20Dice?: Wod20DiceService
  ) {
    this.v5Dice = v5Dice ?? new V5DiceService();
    this.w5Dice = w5Dice ?? new W5DiceService();
    this.wod20Dice = wod20Dice ?? new Wod20DiceService();
  }

  /**
   * Executes a character quick action, applying domain mutations and producing result cards.
   */
  public execute(
    entity: CharacterEntity,
    action: CharacterQuickAction
  ): CharacterQuickActionResult {
    const splatIcon = getSplatEmoji(entity.splat);
    const thumb = entity.avatarUrl ?? undefined;

    if (
      action === CharacterQuickAction.RouseCheck &&
      entity instanceof Vampire5th
    ) {
      const res = entity.performRouseCheck(this.v5Dice, false);
      const dice =
        res.check.rerollDie !== undefined
          ? [res.check.die, res.check.rerollDie]
          : [res.check.die];
      const tray = formatV5DiceTray([], dice);
      const outcomeLabel = res.check.passed
        ? "✅ **Success!** Hunger unchanged."
        : `🩸 **Failed!** Hunger increased to **${res.hungerAfter}/5**${res.torporRisk ? " — ⚠️ **Torpor / Hunger Frenzy Risk (Hunger 5)!**" : ""}.`;
      return {
        bannerText: `🎲 **Rouse Check:** ${outcomeLabel}`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Rouse Check\n` +
          `${tray}  \`[${dice.join(", ")}]\`\n` +
          `${outcomeLabel}`,
        rollResultCard: {
          diceTray: tray,
          accentColor: res.check.passed ? 0x2ecc71 : 0xcd0e0e,
          title: "Rouse Check",
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: outcomeLabel,
          diceBreakdown: `Die: \`[${dice.join(", ")}]\``,
        },
      };
    }

    if (action === CharacterQuickAction.MendSuperficial) {
      if (entity instanceof Vampire5th) {
        const res = entity.performMendSuperficial(this.v5Dice);
        const dice = res.rouseCheck ? [res.rouseCheck.die] : [];
        const tray = dice.length > 0 ? formatV5DiceTray([], dice) : "🩹";
        const rouseNote = res.skippedAtMaxHunger
          ? "Cannot rouse blood at Hunger 5!"
          : res.rouseCheck?.passed
            ? `Rouse succeeded (Hunger ${res.hungerAfter}/5)`
            : `Rouse failed (Hunger increased to ${res.hungerAfter}/5)`;
        const summary = `Healed **${res.healAmount}** Superficial Health • ${rouseNote}.`;
        return {
          bannerText: `🩹 **Mended ${res.healAmount} Superficial Health!** ${rouseNote}.`,
          publicRollBroadcast:
            `## ${splatIcon} ${entity.name} — Mend Superficial Health\n` +
            (dice.length > 0 ? `${tray}  \`[${dice.join(", ")}]\`\n` : "") +
            summary,
          rollResultCard: {
            diceTray: tray,
            accentColor: 0x2ecc71,
            title: "Mend Superficial Health",
            authorLine: `${splatIcon} ${entity.name}`,
            thumbnailUrl: thumb,
            resultSummary: summary,
            diceBreakdown:
              dice.length > 0
                ? `Rouse Die: \`[${dice.join(", ")}]\``
                : undefined,
          },
        };
      }
      if (entity instanceof Character5th) {
        entity.healHealthDamage({ superficial: 1 });
        return { bannerText: "🩹 **Mended 1 Superficial Health damage!**" };
      }
    }

    if (
      action === CharacterQuickAction.RemorseCheck &&
      entity instanceof Vampire5th
    ) {
      const res = entity.performRemorseCheck(this.v5Dice);
      const tray = formatV5DiceTray(res.dice, []);
      const outcomeLabel = res.passed
        ? `✅ **Remorse Success!** Humanity remains at **${res.newHumanity}/10** (Stains cleared).`
        : `💔 **Remorse Failed!** Humanity dropped to **${res.newHumanity}/10** (Stains cleared).`;
      return {
        bannerText: `⚖️ **Remorse Check:** ${outcomeLabel}`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Remorse Check\n` +
          `${tray}  \`[${res.dice.join(", ")}]\`\n` +
          `${outcomeLabel}`,
        rollResultCard: {
          diceTray: tray,
          accentColor: res.passed ? 0x2ecc71 : 0xcd0e0e,
          title: "Remorse Check",
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: outcomeLabel,
          diceBreakdown: `Dice: \`[${res.dice.join(", ")}]\``,
        },
      };
    }

    if (
      action === CharacterQuickAction.FrenzyCheck &&
      entity instanceof Vampire5th
    ) {
      const res = entity.performFrenzyCheck(this.v5Dice, 2);
      const tray = formatV5DiceTray(res.blackDice, []);
      const passed = res.successes >= res.difficulty;
      const outcomeLabel = passed
        ? `✅ **Resisted Frenzy!** (${res.successes}/${res.difficulty} successes)`
        : `🔥 **Frenzy Triggered!** (${res.successes}/${res.difficulty} successes)`;
      return {
        bannerText: `🔥 **Frenzy Check:** ${outcomeLabel}`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Frenzy Check (Diff ${res.difficulty})\n` +
          `${tray}  \`[${res.blackDice.join(", ")}]\`\n` +
          `${outcomeLabel}`,
        rollResultCard: {
          diceTray: tray,
          accentColor: passed ? 0x2ecc71 : 0xcd0e0e,
          title: `Frenzy Check (Diff ${res.difficulty})`,
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: outcomeLabel,
          diceBreakdown: `Dice: \`[${res.blackDice.join(", ")}]\``,
        },
      };
    }

    if (
      action === CharacterQuickAction.WakeRoll &&
      entity instanceof Vampire5th
    ) {
      const res = entity.performWakeRoll(this.v5Dice, {
        blushOfLife: true,
        healWillpower: true,
      });
      const dice = [res.wakeRouse.die];
      if (res.blushOfLifeCheck) {
        dice.push(res.blushOfLifeCheck.die);
      }
      const tray = formatV5DiceTray([], dice);
      const outcomeLabel = res.wakeRouse.passed
        ? `✅ **Success!** Hunger is **${res.hungerAfter}/5** (+${res.willpowerHealed} Sup Willpower recovered).`
        : `🩸 **Failed!** Hunger increased to **${res.hungerAfter}/5** (+${res.willpowerHealed} Sup Willpower recovered).`;
      return {
        bannerText: `🌅 **Wake / Blush of Life:** ${outcomeLabel}`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Wake / Blush of Life\n` +
          `${tray}  \`[${dice.join(", ")}]\`\n` +
          `${outcomeLabel}`,
        rollResultCard: {
          diceTray: tray,
          accentColor: res.wakeRouse.passed ? 0x2ecc71 : 0xcd0e0e,
          title: "Wake / Blush of Life",
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: outcomeLabel,
          diceBreakdown: `Dice: \`[${dice.join(", ")}]\``,
        },
      };
    }

    if (
      action === CharacterQuickAction.RageCheck &&
      entity instanceof Werewolf5th
    ) {
      const res = entity.performRageCheck(this.w5Dice, false);
      const tray = formatW5DiceTray([], [res.check.die]);
      const outcomeLabel = !res.check.passed
        ? `🐺 **Rage Reduced** to **${res.rageAfter}/5**${res.rageAfter === 0 ? " — ⚠️ **Lost the Wolf!**" : ""}.`
        : `🐺 **Rage Held** at **${res.rageAfter}/5**.`;
      return {
        bannerText: `🎲 **Rage Check:** ${outcomeLabel}`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Rage Check\n` +
          `${tray}  \`[${res.check.die}]\`\n` +
          `${outcomeLabel}`,
        rollResultCard: {
          diceTray: tray,
          accentColor: res.check.passed ? 0x2ecc71 : 0xcd0e0e,
          title: "Rage Check",
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: outcomeLabel,
          diceBreakdown: `Die: \`[${res.check.die}]\``,
        },
      };
    }

    if (
      action === CharacterQuickAction.InitiativeRoll &&
      entity instanceof Character20th
    ) {
      const res = entity.rollInitiative(this.wod20Dice);
      const tray = formatWod20DiceTray([res.roll], 1);
      const summary = `**Total Initiative: ${res.total}**\n*(1d10: \`[${res.roll}]\` + Dex+Wits: ${res.dexPlusWits} + Mod: ${res.modifier})*`;
      return {
        bannerText: `⚡ **Initiative:** Rolled **${res.total}** (\`[${res.roll}]\` + ${res.dexPlusWits} Dex+Wits + ${res.modifier} mod).`,
        publicRollBroadcast:
          `## ${splatIcon} ${entity.name} — Initiative Roll\n` +
          `${tray}  \`[${res.roll}]\`\n` +
          summary,
        rollResultCard: {
          diceTray: tray,
          accentColor: 0x3498db,
          title: "Initiative Roll",
          authorLine: `${splatIcon} ${entity.name}`,
          thumbnailUrl: thumb,
          resultSummary: summary,
          diceBreakdown: `1d10: \`[${res.roll}]\``,
        },
      };
    }

    if (
      action === CharacterQuickAction.ShiftCrinos &&
      entity instanceof Werewolf5th
    ) {
      entity.setForm("Crinos");
      return {
        bannerText: "🐺 Shifted into **Crinos** war form! (*Health total +4*).",
      };
    }

    if (
      action === CharacterQuickAction.ShiftHomid &&
      entity instanceof Werewolf5th
    ) {
      entity.setForm("Homid");
      return { bannerText: "👤 Reverted to **Homid** form." };
    }

    if (
      action === CharacterQuickAction.HealDamage &&
      entity instanceof Character20th
    ) {
      entity.healHealthDamage({ bashing: 1 });
      return { bannerText: "🩹 Healed 1 damage box!" };
    }

    return { bannerText: "Executed quick action." };
  }
}
