import type { EmojiName } from "@realm/assets";
import type { ComponentEmojiResolvable } from "discord.js";
import { emojiManager } from "../../framework";

/**
 * Resolves a custom application emoji MD5 hash from `@realm/assets` into a
 * Discord markdown string (`<:hash:id>`). Falls back to `<:hash:0>` when
 * `emojiManager` is not initialized (such as in isolated unit tests).
 *
 * @param hash - The 32-character MD5 emoji name from `Emojis`
 * @returns Formatted Discord emoji string
 */
export function resolveEmoji(hash: EmojiName): string {
  if (emojiManager.isLoaded()) {
    const appEmoji = emojiManager.get(hash);
    if (appEmoji) {
      return appEmoji.toString();
    }
  }
  return `<:${hash}:0>`;
}

/**
 * Resolves a custom application emoji for use inside Discord.js interactive
 * component builders (`ButtonBuilder.setEmoji` or `StringSelectMenuOptionBuilder.setEmoji`).
 * Falls back to a standard Unicode emoji when `emojiManager` is not initialized.
 *
 * @param hash - The 32-character MD5 emoji name from `Emojis`
 * @param fallbackUnicode - Standard Unicode emoji fallback when offline/in tests
 * @returns Discord.js `ComponentEmojiResolvable`
 */
export function resolveComponentEmoji(
  hash: EmojiName,
  fallbackUnicode: string
): ComponentEmojiResolvable {
  if (emojiManager.isLoaded()) {
    const appEmoji = emojiManager.get(hash);
    if (appEmoji?.id) {
      return {
        id: appEmoji.id,
        name: appEmoji.name ?? hash,
      };
    }
  }
  return fallbackUnicode;
}
