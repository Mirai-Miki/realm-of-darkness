import {
  DividerComponent,
  RollBuilderActionsComponent,
  RollBuilderCharacterStatsComponent,
  RollBuilderFormulaComponent,
  RollBuilderSummaryComponent,
  RollDifficultySelectorComponent,
  RollPostActionsComponent,
  RollResultCardComponent,
  RollSpecialMenuComponent,
  RollSubmitButtonComponent,
  RollTraitOrPoolSelectorsComponent,
  TextBlockComponent,
  createAdHocFrenzyModal,
  createAdHocMendModal,
  createAdHocRemorseModal,
  createAdHocWakeModal,
  createGeneralDiceModal,
  createRollModifierModal,
  type RollResultCardProps,
} from "../../ui";
import { ROLL_HANDLER_ID } from "./roll-session.definitions";
import type { CharacterData, DiceRollerType, Snowflake } from "@realm/common";
import type { ScreenRecipe } from "../../ui";
import type { RollSessionStateData } from "./roll-session.definitions";

/**
 * Props for rendering the `/roll` Builder & Execution recipe.
 */
export interface RollBuilderRecipeProps {
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current validated roll session state */
  state: RollSessionStateData;
  /** Optional stored character record */
  character?: CharacterData;
  /** Calculated effective pool count */
  effectivePool: number;
  /**
   * Optional public roll broadcast markdown string (fallback).
   */
  publicRollBroadcast?: string;
  /**
   * Optional structured roll result card properties.
   * When present, renders the standalone jumbo dice tray and the Components V2 Card container.
   */
  rollResultCard?: RollResultCardProps;
}

/**
 * Screen Recipe: Interactive `/roll` Ephemeral Builder & Public Roll Follow-Up.
 *
 * Strictly enforces the message ordering requirement:
 * 1. `primary` (`ephemeral: true`): Updates the ephemeral builder and character tracker view in-place first.
 * 2. `followUps` (`ephemeral: false`): Emits the public dice roll result second so it is the last message seen.
 */
export const RollBuilderRecipe: ScreenRecipe<RollBuilderRecipeProps> = ({
  sessionId,
  state,
  character,
  effectivePool,
  publicRollBroadcast,
  rollResultCard,
}) => ({
  primary: {
    ephemeral: true,
    body: [
      RollBuilderSummaryComponent({
        state,
        character,
      }),
      DividerComponent(),
      ...(character
        ? [
            RollBuilderCharacterStatsComponent({ character }),
            DividerComponent(),
          ]
        : []),
      RollSpecialMenuComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state,
      }),
      DividerComponent(),
      RollTraitOrPoolSelectorsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state,
        character,
      }),
      RollDifficultySelectorComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state,
      }),
      RollBuilderActionsComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state,
        hasCharacter: Boolean(character),
      }),
      DividerComponent(),
      RollBuilderFormulaComponent({
        state,
        character,
        effectivePool,
      }),
      RollSubmitButtonComponent({
        handlerId: ROLL_HANDLER_ID,
        sessionId,
        state,
        effectivePool,
      }),
    ],
  },
  followUps: [
    rollResultCard
      ? {
          ephemeral: false,
          body: [RollResultCardComponent(rollResultCard)],
        }
      : Boolean(publicRollBroadcast) && {
          ephemeral: false,
          body: [
            TextBlockComponent({
              content: publicRollBroadcast ?? "",
            }),
            RollPostActionsComponent({
              handlerId: ROLL_HANDLER_ID,
              sessionId,
              state,
            }),
          ],
        },
  ],
});

/**
 * Props for rendering a standalone Roll Result Card (e.g. in-place card update or broadcast).
 */
export interface RollResultRecipeProps {
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Current validated roll session state */
  state: RollSessionStateData;
  /** Structured roll result card properties */
  rollResultCard: RollResultCardProps;
  /** Whether the card response is ephemeral (defaults to false for public broadcast/update) */
  ephemeral?: boolean;
}

/**
 * Screen Recipe: Standalone Public Dice Roll Result Card.
 *
 * Used for in-place public card updates (rerolls, select reroll toggles) or standalone broadcasts.
 */
export const RollResultRecipe: ScreenRecipe<RollResultRecipeProps> = ({
  rollResultCard,
  ephemeral = false,
}) => ({
  primary: {
    ephemeral,
    body: [RollResultCardComponent(rollResultCard)],
  },
});

/**
 * Screen Recipe: Custom Roll Modifier & Note Modal.
 */
export const RollModifierModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  rollerType: DiceRollerType;
  modifier: number;
  comment: string;
  bloodSurgeReroll?: boolean;
  rouseCheckReroll?: boolean;
  nightmareDice?: number;
}> = ({
  sessionId,
  rollerType,
  modifier,
  comment,
  bloodSurgeReroll,
  rouseCheckReroll,
  nightmareDice,
}) => ({
  kind: "modal",
  modal: createRollModifierModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    rollerType,
    modifier,
    comment,
    bloodSurgeReroll,
    rouseCheckReroll,
    nightmareDice,
  }),
});

/**
 * Screen Recipe: General Polyhedral Dice (`XdY + Modifier`) Modal.
 */
export const GeneralDiceModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  count?: number;
  sides?: number;
  modifier?: number;
}> = ({ sessionId, count, sides, modifier }) => ({
  kind: "modal",
  modal: createGeneralDiceModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    count,
    sides,
    modifier,
  }),
});

/**
 * Screen Recipe: Ad-Hoc Wake for the Night Modal.
 */
export const AdHocWakeModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  humanity?: number;
}> = ({ sessionId, humanity }) => ({
  kind: "modal",
  modal: createAdHocWakeModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    humanity,
  }),
});

/**
 * Screen Recipe: Ad-Hoc Frenzy Resistance Check Modal.
 */
export const AdHocFrenzyModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  difficulty?: number;
  willpower?: number;
  humanity?: number;
  modifier?: number;
}> = ({ sessionId, difficulty, willpower, humanity, modifier }) => ({
  kind: "modal",
  modal: createAdHocFrenzyModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    difficulty,
    willpower,
    humanity,
    modifier,
  }),
});

/**
 * Screen Recipe: Ad-Hoc Remorse Check Modal.
 */
export const AdHocRemorseModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  humanity?: number;
  stains?: number;
}> = ({ sessionId, humanity, stains }) => ({
  kind: "modal",
  modal: createAdHocRemorseModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    humanity,
    stains,
  }),
});

/**
 * Screen Recipe: Ad-Hoc Mend Superficial Damage Modal.
 */
export const AdHocMendModalRecipe: ScreenRecipe<{
  sessionId: Snowflake;
  bloodPotency?: number;
  currentHunger?: number;
}> = ({ sessionId, bloodPotency, currentHunger }) => ({
  kind: "modal",
  modal: createAdHocMendModal({
    handlerId: ROLL_HANDLER_ID,
    sessionId,
    bloodPotency,
    currentHunger,
  }),
});
