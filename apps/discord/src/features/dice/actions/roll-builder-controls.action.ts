import { DiceRollerType, RealmError, UserError } from "@realm/common";
import type { CharacterData, Snowflake } from "@realm/common";
import type { InteractionSessionRepository } from "@realm/repositories";
import { formatRollTraitLabel, renderEngine } from "../../../ui";
import type { InterfaceContext } from "../../../framework";
import {
  RollControl,
  RollSessionStateDataSchema,
  type RollSessionStateData,
} from "../roll-session.definitions";
import {
  RollBuilderRecipe,
  RollModifierModalRecipe,
  RollResultRecipe,
} from "../roll.recipes";
import type { NormalizedRenderEnvelope } from "../../../ui";
import type { ExecuteMainRollAction } from "./execute-main-roll.action";
import { buildCardFromState } from "./roll-card-builder.util";

/**
 * Action handler managing interactive builder selections, toggle buttons, and modal dialogs for `/roll`.
 */
export class RollBuilderControlsAction {
  private readonly sessionRepo: InteractionSessionRepository;
  private readonly mainRollAction: ExecuteMainRollAction;

  /**
   * Initializes the builder controls action handler.
   */
  constructor(
    sessionRepo: InteractionSessionRepository,
    mainRollAction: ExecuteMainRollAction
  ) {
    this.sessionRepo = sessionRepo;
    this.mainRollAction = mainRollAction;
  }

  /**
   * Helper to persist updated roll session state and rebuild the ephemeral roll builder.
   */
  private async updateSessionAndRenderBuilder(
    sessionId: Snowflake,
    nextState: RollSessionStateData,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const updated = await this.sessionRepo.update(
      sessionId,
      { state: nextState },
      RollSessionStateDataSchema
    );
    return renderEngine.build(RollBuilderRecipe, {
      sessionId: updated.id,
      state: updated.state,
      character,
      effectivePool: this.mainRollAction.calculateEffectivePool(
        updated.state,
        character
      ),
    });
  }

  /**
   * Handles interactive controls that configure pool parameters, modifiers, and traits.
   */
  public async handle(
    ctx: InterfaceContext,
    sessionId: Snowflake,
    control: RollControl,
    state: RollSessionStateData,
    character?: CharacterData
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;

    switch (control) {
      case RollControl.OpenCustomModifierModal:
      case RollControl.OpenMoreOptionsModal: {
        return renderEngine.build(RollModifierModalRecipe, {
          sessionId,
          rollerType: state.rollerType,
          modifier: state.modifier,
          comment: state.comment,
          bloodSurgeReroll: state.bloodSurgeReroll,
          rouseCheckReroll: state.rouseCheckReroll,
          nightmareDice:
            state.rollerType === DiceRollerType.Wod20
              ? state.secondaryDice
              : undefined,
        });
      }

      case RollControl.SubmitCustomModifierModal:
      case RollControl.SubmitMoreOptionsModal: {
        if (!interaction.isModalSubmit()) {
          throw new RealmError("Expected ModalSubmitInteraction");
        }
        const rawMod = Number.parseInt(
          interaction.fields.getTextInputValue("modifier").trim(),
          10
        );
        const comment = interaction.fields.getTextInputValue("comment").trim();

        if (Number.isNaN(rawMod) || rawMod < -20 || rawMod > 20) {
          throw new UserError("Modifier must be between -20 and +20.");
        }

        let surgeReroll = Boolean(state.bloodSurgeReroll);
        let rouseReroll = Boolean(state.rouseCheckReroll);
        let secondaryDice = state.secondaryDice;
        let actionBanner = `⚙️ Updated modifier (**${rawMod >= 0 ? `+${rawMod}` : rawMod}**) and note.`;

        if (state.rollerType === DiceRollerType.V5) {
          try {
            const selected =
              interaction.fields.getCheckboxGroup("additional_options");
            surgeReroll = selected.includes("surge_double");
            rouseReroll = selected.includes("discipline_double");
          } catch {
            // Optional field
          }
          actionBanner = `⚙️ Updated modifier (**${rawMod >= 0 ? `+${rawMod}` : rawMod}**), options, and note.`;
        } else if (state.rollerType === DiceRollerType.Wod20) {
          try {
            const rawNightmare = interaction.fields
              .getTextInputValue("nightmare_dice")
              ?.trim();
            if (rawNightmare) {
              const parsed = Number.parseInt(rawNightmare, 10);
              if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 10) {
                secondaryDice = parsed;
              }
            }
          } catch {
            // Optional field
          }
          actionBanner = `⚙️ Updated modifier (**${rawMod >= 0 ? `+${rawMod}` : rawMod}**), Nightmare dice (**${secondaryDice}**), and note.`;
        }

        const nextState: RollSessionStateData = {
          ...state,
          modifier: rawMod,
          comment,
          secondaryDice,
          bloodSurgeReroll: surgeReroll,
          rouseCheckReroll: rouseReroll,
          lastActionBanner: actionBanner,
        };

        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SubmitGeneralDiceModal: {
        if (!interaction.isModalSubmit()) {
          throw new RealmError("Expected ModalSubmitInteraction");
        }
        const count = Number.parseInt(
          interaction.fields.getTextInputValue("count").trim(),
          10
        );
        const sides = Number.parseInt(
          interaction.fields.getTextInputValue("sides").trim(),
          10
        );
        const mod = Number.parseInt(
          interaction.fields.getTextInputValue("modifier").trim(),
          10
        );

        if (
          Number.isNaN(count) ||
          count < 1 ||
          count > 100 ||
          Number.isNaN(sides) ||
          sides < 2 ||
          sides > 1000 ||
          Number.isNaN(mod)
        ) {
          throw new UserError(
            "Please enter valid General Dice parameters (1-100 dice, 2-1000 sides)."
          );
        }

        const rolls: number[] = [];
        for (let i = 0; i < count; i++) {
          rolls.push(Math.floor(Math.random() * sides) + 1);
        }
        const subtotal = rolls.reduce((acc, v) => acc + v, 0);
        const total = subtotal + mod;
        const modText =
          mod === 0 ? "" : mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`;
        const broadcast =
          `## 🎯 ${state.rollerName} — General Roll (${count}d${sides}${modText})\n` +
          `**Total: ${total}** *(Subtotal: ${subtotal}${modText})*\n` +
          `Rolls: \`[${rolls.join(", ")}]\``;

        const nextState: RollSessionStateData = {
          ...state,
          basePool: Math.min(30, count),
          generalSides: sides,
          modifier: Math.max(-20, Math.min(20, mod)),
          lastActionBanner: `🎯 Rolled **${count}d${sides}${modText}** → **Total: ${total}**!`,
        };

        const updated = await this.sessionRepo.update(
          sessionId,
          { state: nextState },
          RollSessionStateDataSchema
        );

        return renderEngine.build(RollBuilderRecipe, {
          sessionId: updated.id,
          state: updated.state,
          character,
          effectivePool: this.mainRollAction.calculateEffectivePool(
            updated.state,
            character
          ),
          publicRollBroadcast: broadcast,
        });
      }

      case RollControl.SelectPhysicalTraitMenu:
      case RollControl.SelectSocialTraitMenu:
      case RollControl.SelectMentalTraitMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const trait = interaction.values[0] ?? "";
        let nextTraits = [...(state.selectedTraits ?? [])];
        let banner: string;

        if (nextTraits.includes(trait)) {
          nextTraits = nextTraits.filter((t) => t !== trait);
          banner = `Deselected **${formatRollTraitLabel(trait)}**.`;
        } else {
          if (nextTraits.length >= 3) {
            nextTraits = [nextTraits[0] ?? "", nextTraits[1] ?? "", trait];
            banner = `Replaced 3rd trait with **${formatRollTraitLabel(trait)}**.`;
          } else {
            nextTraits.push(trait);
            banner = `Added **${formatRollTraitLabel(trait)}** to pool.`;
          }
        }

        const nextState: RollSessionStateData = {
          ...state,
          selectedTraits: nextTraits,
          lastActionBanner: banner,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.ClearPool: {
        const nextState: RollSessionStateData = {
          ...state,
          selectedTraits: [],
          selectedAttribute: undefined,
          selectedSkill: undefined,
          lastActionBanner: "🗑️ Cleared selected trait pool.",
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.ToggleBloodSurge: {
        const nextSurge = !state.bloodSurge;
        const nextState: RollSessionStateData = {
          ...state,
          bloodSurge: nextSurge,
          lastActionBanner: nextSurge
            ? "🩸 Blood Surge activated."
            : "🩸 Blood Surge deactivated.",
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.ToggleRouseCheck: {
        const nextRouse = !state.rouseCheck;
        const nextState: RollSessionStateData = {
          ...state,
          rouseCheck: nextRouse,
          lastActionBanner: nextRouse
            ? "🔥 Rouse Check will be rolled alongside this test."
            : "🔥 Rouse Check deactivated.",
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SelectAttributeMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const attr = interaction.values[0];
        const nextState: RollSessionStateData = {
          ...state,
          selectedAttribute: attr,
          lastActionBanner: `Selected Attribute: **${formatRollTraitLabel(attr ?? "")}**.`,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SelectSkillMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const skill = interaction.values[0];
        const nextState: RollSessionStateData = {
          ...state,
          selectedSkill: skill,
          lastActionBanner: `Selected Skill/Ability: **${formatRollTraitLabel(skill ?? "")}**.`,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SelectPoolSizeMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const pool = Number.parseInt(interaction.values[0] ?? "4", 10);
        const nextState: RollSessionStateData = {
          ...state,
          basePool: pool,
          lastActionBanner: `Updated base pool to **${pool} dice**.`,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SelectSecondaryDiceMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const sec = Number.parseInt(interaction.values[0] ?? "0", 10);
        const nextState: RollSessionStateData = {
          ...state,
          secondaryDice: sec,
          lastActionBanner: `Updated secondary dice count to **${sec}**.`,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.SelectDifficultyMenu: {
        if (!interaction.isStringSelectMenu()) {
          throw new RealmError("Expected StringSelectMenuInteraction");
        }
        const diff = Number.parseInt(interaction.values[0] ?? "1", 10);
        const nextState: RollSessionStateData = {
          ...state,
          difficulty: diff,
          lastActionBanner: `Updated difficulty / DC to **${diff}**.`,
        };
        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.ToggleOption1: {
        const nextState: RollSessionStateData = { ...state };
        if (
          nextState.rollerType === DiceRollerType.V5 ||
          nextState.rollerType === DiceRollerType.W5
        ) {
          nextState.bloodSurge = !nextState.bloodSurge;
          nextState.lastActionBanner = `Toggled Surge/Crinos bonus **${nextState.bloodSurge ? "ON" : "OFF"}**.`;
        } else if (nextState.rollerType === DiceRollerType.H5) {
          nextState.bloodSurge = !nextState.bloodSurge;
          nextState.lastActionBanner = nextState.bloodSurge
            ? "🎯 Desperation dice will be rolled alongside this test."
            : "🎯 Desperation dice deactivated.";
        } else if (nextState.rollerType === DiceRollerType.Wod20) {
          nextState.specialty = !nextState.specialty;
          nextState.lastActionBanner = `Toggled Specialty (10s count double) **${nextState.specialty ? "ON" : "OFF"}**.`;
        } else if (nextState.rollerType === DiceRollerType.Cod) {
          nextState.roteAction = !nextState.roteAction;
          nextState.lastActionBanner = `Toggled Rote Action **${nextState.roteAction ? "ON" : "OFF"}**.`;
        }

        return this.updateSessionAndRenderBuilder(
          sessionId,
          nextState,
          character
        );
      }

      case RollControl.ToggleOption2: {
        const nextState: RollSessionStateData = { ...state };
        if (nextState.rollerType === DiceRollerType.W5) {
          nextState.trainedParticipants =
            (nextState.trainedParticipants + 1) % 6;
          nextState.lastActionBanner = `Set Rite Trained Participants to **+${nextState.trainedParticipants}**.`;
        } else if (nextState.rollerType === DiceRollerType.Wod20) {
          nextState.willpowerAutoSuccess = !nextState.willpowerAutoSuccess;
          nextState.lastActionBanner = `Toggled Auto-Willpower (+1 Success) **${nextState.willpowerAutoSuccess ? "ON" : "OFF"}**.`;
        } else if (nextState.rollerType === DiceRollerType.Cod) {
          const cycle: Record<number, number> = { 10: 9, 9: 8, 8: 11, 11: 10 };
          nextState.explodeThreshold = cycle[nextState.explodeThreshold] ?? 10;
          nextState.lastActionBanner = `Updated Explode Threshold to **${nextState.explodeThreshold === 11 ? "No Explode" : `${nextState.explodeThreshold}-Again`}**.`;
        }

        const updated = await this.sessionRepo.update(
          sessionId,
          { state: nextState },
          RollSessionStateDataSchema
        );
        return renderEngine.build(RollBuilderRecipe, {
          sessionId: updated.id,
          state: updated.state,
          character,
          effectivePool: this.mainRollAction.calculateEffectivePool(
            updated.state,
            character
          ),
        });
      }

      case RollControl.SelectRerollToggle: {
        const nextShow = !state.showSelectRerollMenu;
        const nextState: RollSessionStateData = {
          ...state,
          showSelectRerollMenu: nextShow,
        };
        const updated = await this.sessionRepo.update(
          sessionId,
          { state: nextState },
          RollSessionStateDataSchema
        );

        const card = buildCardFromState({
          sessionId: updated.id,
          state: updated.state,
          character,
        });

        return renderEngine.build(RollResultRecipe, {
          sessionId: updated.id,
          state: updated.state,
          rollResultCard: card,
          ephemeral: false,
        });
      }

      default:
        throw new RealmError("Unknown builder control", {
          fields: { control },
        });
    }
  }
}
