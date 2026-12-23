import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextDisplayBuilder,
} from "discord.js";
import { DurationKind } from "@realm/common";
import type {
  ActiveEffectInstanceData,
  CharacterData,
  Snowflake,
} from "@realm/common";
import { encodeSessionCustomId } from "../../../framework";
import { CharacterControl } from "../../../features/character/character-session.definitions";
import type { UIComponent } from "../../engine";

/**
 * Props for `CharacterEffectsComponent`.
 */
export interface CharacterEffectsProps {
  /** Target coordinator/handler ID */
  handlerId: string;
  /** PostgreSQL `interaction_sessions` Snowflake ID */
  sessionId: Snowflake;
  /** Full authoritative character record from repository */
  character: CharacterData;
}

/**
 * Formats an active effect's duration into a compact Discord label.
 */
function formatEffectDuration(effect: ActiveEffectInstanceData): string {
  switch (effect.duration.kind) {
    case DurationKind.Permanent:
      return "Permanent";
    case DurationKind.Manual:
      return "Manual toggle";
    case DurationKind.Rounds:
      return `${effect.duration.remainingRounds}/${effect.duration.totalRounds} rounds`;
    case DurationKind.Uses:
      return `${effect.duration.remainingUses}/${effect.duration.totalUses} uses`;
    case DurationKind.Narrative:
      return `Until end of ${effect.duration.scope}`;
    case DurationKind.Until:
      return `Until ${effect.duration.expiresAt.slice(0, 10)}`;
  }
}

/**
 * Formats a single active effect line for display in Discord.
 */
function formatEffectLine(effect: ActiveEffectInstanceData): string {
  const stackSuffix = effect.stacks > 1 ? ` (×${effect.stacks})` : "";
  const durationLabel = formatEffectDuration(effect);
  const statusIcon = effect.enabled ? "✅" : "⏸️";
  return `${statusIcon} **${effect.cachedName}**${stackSuffix} — *${durationLabel}*`;
}

/**
 * Renders the Effects tab showing grouped Permanent/Passive, Temporary/Tracked,
 * and Disabled active effects, plus an interactive toggle dropdown when effects exist.
 *
 * @param props - Handler ID, session ID, and character data
 * @returns `UIFragment` containing text summary and optional toggle select menu
 */
export const CharacterEffectsComponent: UIComponent<CharacterEffectsProps> = ({
  handlerId,
  sessionId,
  character,
}) => {
  const effects = character.activeEffects ?? [];

  if (effects.length === 0) {
    return new TextDisplayBuilder().setContent(
      "## ✨ Active Effects\n*No active effects are currently attached to this character.*"
    );
  }

  const permanent = effects.filter(
    (e) =>
      e.enabled &&
      (e.duration.kind === DurationKind.Permanent ||
        e.duration.kind === DurationKind.Manual)
  );
  const temporary = effects.filter(
    (e) =>
      e.enabled &&
      e.duration.kind !== DurationKind.Permanent &&
      e.duration.kind !== DurationKind.Manual
  );
  const disabled = effects.filter((e) => !e.enabled);

  const lines: string[] = ["## ✨ Active Effects"];

  if (permanent.length > 0) {
    lines.push("\n### Passive / Permanent");
    lines.push(...permanent.map(formatEffectLine));
  }
  if (temporary.length > 0) {
    lines.push("\n### Temporary / Tracked");
    lines.push(...temporary.map(formatEffectLine));
  }
  if (disabled.length > 0) {
    lines.push("\n### Disabled / Toggled Off");
    lines.push(...disabled.map(formatEffectLine));
  }

  const textBlock = new TextDisplayBuilder().setContent(lines.join("\n"));

  const options = effects.slice(0, 25).map((effect) =>
    new StringSelectMenuOptionBuilder()
      .setLabel(effect.cachedName.slice(0, 100))
      .setDescription(
        `${effect.enabled ? "Disable" : "Enable"} • ${formatEffectDuration(effect)}`.slice(
          0,
          100
        )
      )
      .setValue(effect.id)
      .setEmoji(effect.enabled ? "⏸️" : "✅")
  );

  const selectRow =
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(
          encodeSessionCustomId(
            handlerId,
            sessionId,
            CharacterControl.ToggleEffectMenu
          )
        )
        .setPlaceholder("Toggle an active effect ON / OFF...")
        .addOptions(options)
    );

  return [textBlock, selectRow];
};
