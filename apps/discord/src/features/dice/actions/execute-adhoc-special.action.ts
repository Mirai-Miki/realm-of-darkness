import { RealmError, UserError } from "@realm/common";
import { renderEngine, type NormalizedRenderEnvelope } from "../../../ui";
import {
  AdHocFrenzyModalRecipe,
  AdHocMendModalRecipe,
  AdHocRemorseModalRecipe,
  AdHocWakeModalRecipe,
} from "../roll.recipes";
import {
  RollControl,
  SpecialRollType,
  type RollSessionStateData,
} from "../roll-session.definitions";
import type { Snowflake } from "@realm/common";
import type { InterfaceContext } from "../../../framework";
import type {
  AdHocSpecialParams,
  ExecuteSpecialRollAction,
} from "./execute-special-roll.action";

/**
 * Action handler managing the interactive modal lifecycle for ad-hoc tabletop special checks.
 *
 * Prompts the user with Discord Components V2 Modals to collect traits
 * (Humanity, Stains, Willpower, Blood Potency) that are absent when rolling without an attached character.
 */
export class ExecuteAdHocSpecialAction {
  /**
   * Determines whether a given special roll type requires trait input from an ad-hoc user.
   *
   * @param specialType - The chosen special roll type
   * @returns True if the roll relies on character traits unavailable in ad-hoc mode
   */
  public needsModal(specialType: SpecialRollType): boolean {
    return (
      specialType === SpecialRollType.WakeRoll ||
      specialType === SpecialRollType.FrenzyCheck ||
      specialType === SpecialRollType.RemorseCheck ||
      specialType === SpecialRollType.MendSuperficial
    );
  }

  /**
   * Constructs the appropriate Discord Modal recipe for the requested ad-hoc special roll.
   *
   * @param sessionId - Active interaction session ID
   * @param state - Current roll session state
   * @param specialType - Chosen special roll type
   * @returns Modal render envelope
   */
  public buildModal(
    sessionId: Snowflake,
    state: RollSessionStateData,
    specialType: SpecialRollType
  ): NormalizedRenderEnvelope {
    switch (specialType) {
      case SpecialRollType.WakeRoll:
        return renderEngine.build(AdHocWakeModalRecipe, {
          sessionId,
          humanity: 7,
        });

      case SpecialRollType.FrenzyCheck:
        return renderEngine.build(AdHocFrenzyModalRecipe, {
          sessionId,
          difficulty: state.difficulty > 0 ? state.difficulty : 2,
          willpower: 5,
          humanity: 7,
          modifier: state.modifier,
        });

      case SpecialRollType.RemorseCheck:
        return renderEngine.build(AdHocRemorseModalRecipe, {
          sessionId,
          humanity: 7,
          stains: 1,
        });

      case SpecialRollType.MendSuperficial:
        return renderEngine.build(AdHocMendModalRecipe, {
          sessionId,
          bloodPotency: 1,
          currentHunger: state.secondaryDice,
        });

      default:
        throw new UserError("Selected special roll does not require a modal.");
    }
  }

  /**
   * Handles modal submission interactions for ad-hoc special rolls, parses inputs,
   * and dispatches execution to `ExecuteSpecialRollAction`.
   *
   * @param ctx - Interaction context
   * @param sessionId - Session Snowflake ID
   * @param state - Current roll session state
   * @param control - The modal submit control enum
   * @param specialAction - Injected special roll execution action
   * @returns NormalizedRenderEnvelope
   */
  public async handleModalSubmit(
    ctx: InterfaceContext,
    sessionId: Snowflake,
    state: RollSessionStateData,
    control: RollControl,
    specialAction: ExecuteSpecialRollAction
  ): Promise<NormalizedRenderEnvelope> {
    const { interaction } = ctx;
    if (!interaction.isModalSubmit()) {
      throw new RealmError("Expected ModalSubmitInteraction");
    }

    switch (control) {
      case RollControl.SubmitAdHocWakeModal: {
        const rawHumanity = Number.parseInt(
          interaction.fields.getTextInputValue("humanity").trim(),
          10
        );
        if (Number.isNaN(rawHumanity) || rawHumanity < 1 || rawHumanity > 10) {
          throw new UserError("Humanity must be a number between 1 and 10.");
        }

        let blushOfLife = false;
        let healAgg = false;
        let healWillpower = false;

        try {
          const selected = interaction.fields.getCheckboxGroup("wake_options");
          blushOfLife = selected.includes("blushOfLife");
          healAgg = selected.includes("healAgg");
          healWillpower = selected.includes("healWillpower");
        } catch {
          // Checkbox group may be empty
        }

        const adHocParams: AdHocSpecialParams = {
          humanity: rawHumanity,
          wakeOptions: {
            blushOfLife,
            healAgg,
            healWillpower,
          },
        };

        return specialAction.execute(
          sessionId,
          state,
          SpecialRollType.WakeRoll,
          undefined,
          adHocParams
        );
      }

      case RollControl.SubmitAdHocFrenzyModal: {
        const rawDiff = Number.parseInt(
          interaction.fields.getTextInputValue("difficulty").trim(),
          10
        );
        const rawWp = Number.parseInt(
          interaction.fields.getTextInputValue("willpower").trim(),
          10
        );
        const rawHumanity = Number.parseInt(
          interaction.fields.getTextInputValue("humanity").trim(),
          10
        );
        const rawMod = Number.parseInt(
          interaction.fields.getTextInputValue("modifier")?.trim() || "0",
          10
        );

        if (Number.isNaN(rawDiff) || rawDiff < 1 || rawDiff > 10) {
          throw new UserError("Difficulty must be between 1 and 10.");
        }
        if (Number.isNaN(rawWp) || rawWp < 1 || rawWp > 10) {
          throw new UserError("Willpower must be between 1 and 10.");
        }
        if (Number.isNaN(rawHumanity) || rawHumanity < 1 || rawHumanity > 10) {
          throw new UserError("Humanity must be between 1 and 10.");
        }

        const adHocParams: AdHocSpecialParams = {
          difficulty: rawDiff,
          willpower: rawWp,
          humanity: rawHumanity,
          modifier: Number.isNaN(rawMod) ? 0 : rawMod,
        };

        return specialAction.execute(
          sessionId,
          state,
          SpecialRollType.FrenzyCheck,
          undefined,
          adHocParams
        );
      }

      case RollControl.SubmitAdHocRemorseModal: {
        const rawHumanity = Number.parseInt(
          interaction.fields.getTextInputValue("humanity").trim(),
          10
        );
        const rawStains = Number.parseInt(
          interaction.fields.getTextInputValue("stains").trim(),
          10
        );

        if (Number.isNaN(rawHumanity) || rawHumanity < 1 || rawHumanity > 10) {
          throw new UserError("Humanity must be between 1 and 10.");
        }
        if (Number.isNaN(rawStains) || rawStains < 1 || rawStains > 10) {
          throw new UserError("Stains must be between 1 and 10.");
        }

        const adHocParams: AdHocSpecialParams = {
          humanity: rawHumanity,
          stains: rawStains,
        };

        return specialAction.execute(
          sessionId,
          state,
          SpecialRollType.RemorseCheck,
          undefined,
          adHocParams
        );
      }

      case RollControl.SubmitAdHocMendModal: {
        const rawBp = Number.parseInt(
          interaction.fields.getTextInputValue("bloodPotency").trim(),
          10
        );
        const rawHunger = Number.parseInt(
          interaction.fields.getTextInputValue("currentHunger").trim(),
          10
        );

        if (Number.isNaN(rawBp) || rawBp < 0 || rawBp > 10) {
          throw new UserError("Blood Potency must be between 0 and 10.");
        }
        if (Number.isNaN(rawHunger) || rawHunger < 0 || rawHunger > 5) {
          throw new UserError("Current Hunger must be between 0 and 5.");
        }

        const adHocParams: AdHocSpecialParams = {
          bloodPotency: rawBp,
          currentHunger: rawHunger,
        };

        return specialAction.execute(
          sessionId,
          state,
          SpecialRollType.MendSuperficial,
          undefined,
          adHocParams
        );
      }

      default:
        throw new RealmError(
          `Unhandled ad-hoc special modal control: ${control}`
        );
    }
  }
}
