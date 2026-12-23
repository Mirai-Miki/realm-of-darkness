import { UserError } from "@realm/common";
import type { ICharacterRepository, Snowflake } from "@realm/common";
import {
  Changeling20th,
  Character20th,
  Character5th,
  CharacterFactory,
  Ghoul5th,
  Human5th,
  Hunter5th,
  Mage20th,
  Vampire20th,
  Vampire5th,
  Werewolf5th,
} from "@realm/core";
import type { CharacterEntity } from "@realm/core";
import type { InteractionSessionRepository } from "@realm/repositories";
import { renderEngine, type RollResultCardProps } from "../../../ui";
import {
  CharacterControl,
  CharacterHealthAction,
  CharacterHealthActionSchema,
  CharacterQuickActionSchema,
  CharacterSessionStateDataSchema,
  CharacterSplatTrackerAction,
  CharacterSplatTrackerActionSchema,
  CharacterWillpowerAction,
  CharacterWillpowerActionSchema,
  type CharacterSessionStateData,
} from "../character-session.definitions";
import { CharacterEditorHomeRecipe } from "../character.recipes";
import type { NormalizedRenderEnvelope } from "../../../ui";
import { CharacterQuickActionAction } from "./character-quick-action.action";

/**
 * Action handler for updating health, willpower, hunger, rage, and splat trackers.
 */
export class CharacterTrackerAction {
  private readonly sessionRepo: InteractionSessionRepository;
  private readonly characterRepo: ICharacterRepository;
  private readonly quickAction: CharacterQuickActionAction;

  /**
   * Initializes the CharacterTrackerAction.
   */
  constructor(
    sessionRepo: InteractionSessionRepository,
    characterRepo: ICharacterRepository,
    quickAction?: CharacterQuickActionAction
  ) {
    this.sessionRepo = sessionRepo;
    this.characterRepo = characterRepo;
    this.quickAction = quickAction ?? new CharacterQuickActionAction();
  }

  /**
   * Dispatches interactive tracker controls, buttons, and select menus.
   */
  public async handleTrackerAction(
    sessionId: Snowflake,
    sessionState: CharacterSessionStateData,
    control: string,
    selectValue?: string
  ): Promise<NormalizedRenderEnvelope> {
    if (!sessionState.characterId) {
      throw new UserError("No active character linked to this session.");
    }

    const characterData = await this.characterRepo.findById(
      sessionState.characterId
    );
    if (!characterData) {
      throw new UserError("Character not found.");
    }

    const entity = CharacterFactory.create(characterData);
    let bannerText = "Updated character tracker.";
    let publicRollBroadcast: string | undefined;
    let rollResultCard: RollResultCardProps | undefined;

    switch (control) {
      // Vampire 5th: Hunger
      case CharacterControl.IncreaseHunger:
        if (entity instanceof Vampire5th) {
          const next = entity.increaseHunger(1);
          bannerText = `🩸 Adjusted **Hunger** to **${next}/5**.`;
        }
        break;

      case CharacterControl.DecreaseHunger:
        if (entity instanceof Vampire5th) {
          const next = entity.decreaseHunger(1);
          bannerText = `🩸 Adjusted **Hunger** to **${next}/5**.`;
        }
        break;

      // Hunter 5th: Desperation
      case CharacterControl.IncreaseDesperation:
        if (entity instanceof Hunter5th) {
          entity.increaseDesperation(1);
          bannerText = `🎯 Adjusted **Desperation** to **${entity.desperation}/5**.`;
        }
        break;

      case CharacterControl.DecreaseDesperation:
        if (entity instanceof Hunter5th) {
          entity.decreaseDesperation(1);
          bannerText = `🎯 Adjusted **Desperation** to **${entity.desperation}/5**.`;
        }
        break;

      // Willpower quick buttons
      case CharacterControl.IncreaseWillpower:
        if (entity instanceof Character5th) {
          entity.takeWillpowerDamage({ superficial: 1 });
          bannerText = `🧠 Adjusted **Superficial Willpower Damage** to **${entity.willpower.superficial}/${entity.willpower.total}**.`;
        } else if (entity instanceof Character20th) {
          entity.restoreWillpower(1);
          bannerText = `🧠 Restored **Willpower** to **${entity.willpower.current}/${entity.willpower.total}**.`;
        }
        break;

      case CharacterControl.DecreaseWillpower:
        if (entity instanceof Character5th) {
          entity.healWillpowerDamage({ superficial: 1 });
          bannerText = `🧠 Healed **Superficial Willpower Damage** to **${entity.willpower.superficial}/${entity.willpower.total}**.`;
        } else if (entity instanceof Character20th) {
          entity.spendWillpower(1);
          bannerText = `🧠 Spent **1 Willpower** (remaining: **${entity.willpower.current}/${entity.willpower.total}**).`;
        }
        break;

      // Werewolf 5th: Rage & Form
      case CharacterControl.IncreaseRage:
        if (entity instanceof Werewolf5th) {
          entity.increaseRage(1);
          bannerText = `🐺 Adjusted **Rage** to **${entity.rage}/5**.`;
        }
        break;

      case CharacterControl.DecreaseRage:
        if (entity instanceof Werewolf5th) {
          entity.decreaseRage(1);
          bannerText = `🐺 Adjusted **Rage** to **${entity.rage}/5**.`;
        }
        break;

      case CharacterControl.ShiftCrinos:
        if (entity instanceof Werewolf5th) {
          entity.setForm("Crinos");
          bannerText =
            "🐺 Shifted into **Crinos** war form! (*Health total +4*).";
        }
        break;

      case CharacterControl.ShiftHomid:
        if (entity instanceof Werewolf5th) {
          entity.setForm("Homid");
          bannerText = "👤 Reverted to **Homid** form.";
        }
        break;

      // Vampire 20th: Blood Pool & Willpower
      case CharacterControl.SpendBlood:
        if (entity instanceof Vampire20th) {
          entity.spendBlood(1);
          bannerText = `🩸 Spent **1 Blood** (remaining: **${entity.bloodPool.current}/${entity.bloodPool.total}**).`;
        }
        break;

      case CharacterControl.SlakeBlood:
        if (entity instanceof Vampire20th) {
          entity.slakeBlood(1);
          bannerText = `🩸 Slaked blood (total: **${entity.bloodPool.current}/${entity.bloodPool.total}**).`;
        }
        break;

      case CharacterControl.SpendWillpower:
        if (entity instanceof Character20th) {
          entity.spendWillpower(1);
          bannerText = `🧠 Spent **1 Willpower** (remaining: **${entity.willpower.current}/${entity.willpower.total}**).`;
        }
        break;

      case CharacterControl.RestoreWillpower:
        if (entity instanceof Character20th) {
          entity.restoreWillpower(1);
          bannerText = `🧠 Restored **Willpower** to **${entity.willpower.current}/${entity.willpower.total}**.`;
        }
        break;

      // Dedicated Health Tracker Menu
      case CharacterControl.HealthTrackerMenu: {
        const parsed = CharacterHealthActionSchema.safeParse(selectValue);
        if (!parsed.success) {
          throw new UserError("Invalid health tracker action selected.");
        }
        bannerText = this.applyHealthAction(entity, parsed.data);
        break;
      }

      // Dedicated Willpower Tracker Menu
      case CharacterControl.WillpowerTrackerMenu: {
        const parsed = CharacterWillpowerActionSchema.safeParse(selectValue);
        if (!parsed.success) {
          throw new UserError("Invalid willpower tracker action selected.");
        }
        bannerText = this.applyWillpowerAction(entity, parsed.data);
        break;
      }

      // Dedicated Splat Tracker Menu
      case CharacterControl.SplatTrackerMenu: {
        const parsed = CharacterSplatTrackerActionSchema.safeParse(selectValue);
        if (!parsed.success) {
          throw new UserError("Invalid splat tracker action selected.");
        }
        bannerText = this.applySplatTrackerAction(entity, parsed.data);
        break;
      }

      // Quick Action & Rolling Dropdown
      case CharacterControl.QuickActionMenu: {
        const parsed = CharacterQuickActionSchema.safeParse(selectValue);
        if (!parsed.success) {
          throw new UserError("Invalid quick action selected.");
        }
        const outcome = this.quickAction.execute(entity, parsed.data);
        bannerText = outcome.bannerText;
        publicRollBroadcast = outcome.publicRollBroadcast;
        rollResultCard = outcome.rollResultCard;
        break;
      }
    }

    const updatedData = await this.characterRepo.update(entity.toData());

    const updatedSession = await this.sessionRepo.update(
      sessionId,
      {
        state: { ...sessionState, lastActionBanner: bannerText },
      },
      CharacterSessionStateDataSchema
    );

    return renderEngine.build(CharacterEditorHomeRecipe, {
      sessionId: updatedSession.id,
      character: updatedData,
      concept: updatedSession.state.concept,
      ambition: updatedSession.state.ambition,
      bannerText,
      publicRollBroadcast,
      rollResultCard,
    });
  }

  /**
   * Applies Health Tracker dropdown mutations to the hydrated domain entity.
   */
  public applyHealthAction(
    entity: CharacterEntity,
    action: CharacterHealthAction
  ): string {
    if (entity instanceof Character5th) {
      switch (action) {
        case CharacterHealthAction.TakeSuperficial:
          entity.takeHealthDamage({ superficial: 1 });
          return `💛 Took **1 Superficial Health** damage (${entity.health.superficial} Sup, ${entity.health.aggravated} Agg / ${entity.health.total}).`;
        case CharacterHealthAction.HealSuperficial:
          entity.healHealthDamage({ superficial: 1 });
          return "💚 Healed **1 Superficial Health** damage.";
        case CharacterHealthAction.TakeAggravated:
          entity.takeHealthDamage({ aggravated: 1 });
          return `❤️ Took **1 Aggravated Health** damage (${entity.health.aggravated} Agg / ${entity.health.total}).`;
        case CharacterHealthAction.HealAggravated:
          entity.healHealthDamage({ aggravated: 1 });
          return "✨ Healed **1 Aggravated Health** damage.";
        default:
          return "Updated Health tracker.";
      }
    }

    if (entity instanceof Character20th) {
      switch (action) {
        case CharacterHealthAction.TakeBashing:
          entity.takeHealthDamage({ bashing: 1 });
          return "💛 Took **1 Bashing** damage.";
        case CharacterHealthAction.HealBashing:
          entity.healHealthDamage({ bashing: 1 });
          return "💚 Healed **1 Bashing** damage.";
        case CharacterHealthAction.TakeLethal:
          entity.takeHealthDamage({ lethal: 1 });
          return "❤️ Took **1 Lethal** damage.";
        case CharacterHealthAction.HealLethal:
          entity.healHealthDamage({ lethal: 1 });
          return "🩹 Healed **1 Lethal** damage.";
        case CharacterHealthAction.TakeAggravated:
          entity.takeHealthDamage({ aggravated: 1 });
          return "💜 Took **1 Aggravated** damage.";
        case CharacterHealthAction.HealAggravated:
          entity.healHealthDamage({ aggravated: 1 });
          return "✨ Healed **1 Aggravated** damage.";
        default:
          return "Updated Health tracker.";
      }
    }

    return "Updated Health tracker.";
  }

  /**
   * Applies Willpower Tracker dropdown mutations to the hydrated domain entity.
   */
  public applyWillpowerAction(
    entity: CharacterEntity,
    action: CharacterWillpowerAction
  ): string {
    if (entity instanceof Character5th) {
      switch (action) {
        case CharacterWillpowerAction.TakeSuperficial:
          entity.takeWillpowerDamage({ superficial: 1 });
          return `🧠 Spent / Took **1 Superficial Willpower** (${entity.willpower.superficial} Sup / ${entity.willpower.total}).`;
        case CharacterWillpowerAction.HealSuperficial:
          entity.healWillpowerDamage({ superficial: 1 });
          return "💚 Restored **1 Superficial Willpower**.";
        case CharacterWillpowerAction.TakeAggravated:
          entity.takeWillpowerDamage({ aggravated: 1 });
          return "❤️ Took **1 Aggravated Willpower** damage.";
        case CharacterWillpowerAction.HealAggravated:
          entity.healWillpowerDamage({ aggravated: 1 });
          return "✨ Healed **1 Aggravated Willpower** damage.";
        default:
          return "Updated Willpower tracker.";
      }
    }

    if (entity instanceof Character20th) {
      switch (action) {
        case CharacterWillpowerAction.SpendTemporary:
          entity.spendWillpower(1);
          return `🧠 Spent **1 Temporary Willpower** (${entity.willpower.current}/${entity.willpower.total}).`;
        case CharacterWillpowerAction.RestoreTemporary:
          entity.restoreWillpower(1);
          return `💚 Restored **1 Temporary Willpower** (${entity.willpower.current}/${entity.willpower.total}).`;
        default:
          return "Updated Willpower tracker.";
      }
    }

    return "Updated Willpower tracker.";
  }

  /**
   * Applies Humanity / Splat Tracker dropdown mutations to the hydrated domain entity.
   */
  public applySplatTrackerAction(
    entity: CharacterEntity,
    action: CharacterSplatTrackerAction
  ): string {
    if (
      entity instanceof Vampire5th ||
      entity instanceof Human5th ||
      entity instanceof Ghoul5th
    ) {
      switch (action) {
        case CharacterSplatTrackerAction.AddStain:
          entity.takeStains(1);
          return `🩸 Added **1 Stain** (Humanity: ${entity.humanity.total}/10, Stains: ${entity.humanity.stains}).`;
        case CharacterSplatTrackerAction.RemoveStain:
          entity.clearStains(1);
          return `✨ Removed **1 Stain** (Stains: ${entity.humanity.stains}).`;
        case CharacterSplatTrackerAction.LoseHumanity:
          entity.setHumanity(Math.max(0, entity.humanity.total - 1), 0);
          return `💔 Lost **1 Humanity** (now **${entity.humanity.total}/10**, Stains cleared).`;
        case CharacterSplatTrackerAction.GainHumanity:
          entity.setHumanity(Math.min(10, entity.humanity.total + 1));
          return `💚 Gained **1 Humanity** (now **${entity.humanity.total}/10**).`;
        default:
          break;
      }
    }

    if (entity instanceof Werewolf5th) {
      switch (action) {
        case CharacterSplatTrackerAction.ShiftCrinos:
          entity.setForm("Crinos");
          return "🐺 Shifted into **Crinos** war form! (*Health total +4*).";
        case CharacterSplatTrackerAction.ShiftHomid:
          entity.setForm("Homid");
          return "👤 Reverted to **Homid** form.";
        case CharacterSplatTrackerAction.ShiftLupus:
          entity.setForm("Lupus");
          return "🐾 Shifted into **Lupus** form.";
        case CharacterSplatTrackerAction.GainHarano:
          entity.increaseHarano(1);
          return `🖤 Increased **Harano** to **${entity.harano}/5**.`;
        case CharacterSplatTrackerAction.GainHauglosk:
          entity.increaseHauglosk(1);
          return `⚡ Increased **Hauglosk** to **${entity.hauglosk}/5**.`;
        default:
          break;
      }
    }

    if (entity instanceof Hunter5th) {
      switch (action) {
        case CharacterSplatTrackerAction.IncreaseDanger:
          entity.increaseDanger(1);
          return `⚠️ Increased **Danger** to **${entity.danger}/5**.`;
        case CharacterSplatTrackerAction.DecreaseDanger:
          entity.decreaseDanger(1);
          return `🛡️ Decreased **Danger** to **${entity.danger}/5**.`;
        case CharacterSplatTrackerAction.ToggleDespair:
          entity.setDespair(!entity.despair);
          return entity.despair
            ? "🌑 Entered **Despair**!"
            : "✅ Recovered from **Despair**!";
        default:
          break;
      }
    }

    if (entity instanceof Mage20th) {
      switch (action) {
        case CharacterSplatTrackerAction.GainQuintessence:
          entity.gainQuintessence(1);
          return `✨ Gained **1 Quintessence** (${entity.quintessence.quintessence}/20).`;
        case CharacterSplatTrackerAction.SpendQuintessence:
          entity.spendQuintessence(1);
          return `🔥 Spent **1 Quintessence** (${entity.quintessence.quintessence}/20).`;
        case CharacterSplatTrackerAction.GainParadox:
          entity.gainParadox(1);
          return `⚡ Gained **1 Paradox** (${entity.quintessence.paradox}/20).`;
        case CharacterSplatTrackerAction.MitigateParadox:
          entity.dischargeParadox(1);
          return `🛡️ Discharged **1 Paradox** (${entity.quintessence.paradox}/20).`;
        default:
          break;
      }
    }

    if (entity instanceof Changeling20th) {
      switch (action) {
        case CharacterSplatTrackerAction.GainGlamour:
          entity.gainGlamour(1);
          return `✨ Gained **1 Glamour** (${entity.glamour.current}/${entity.glamour.total}).`;
        case CharacterSplatTrackerAction.SpendGlamour:
          entity.spendGlamour(1);
          return `🦋 Spent **1 Glamour** (${entity.glamour.current}/${entity.glamour.total}).`;
        case CharacterSplatTrackerAction.GainNightmare:
          entity.gainNightmare(1);
          return `🌙 Gained **1 Temporary Nightmare** (${entity.nightmare.temporary}/10).`;
        default:
          break;
      }
    }

    if (entity instanceof Vampire20th) {
      if (action === CharacterSplatTrackerAction.SpendBlood) {
        entity.spendBlood(1);
        return `🩸 Spent **1 Blood** (${entity.bloodPool.current}/${entity.bloodPool.total}).`;
      }
      if (action === CharacterSplatTrackerAction.SlakeBlood) {
        entity.slakeBlood(1);
        return `🍷 Slaked **1 Blood** (${entity.bloodPool.current}/${entity.bloodPool.total}).`;
      }
    }

    return "Updated splat tracker.";
  }
}
