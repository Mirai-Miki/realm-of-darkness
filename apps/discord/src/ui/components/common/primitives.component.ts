import {
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from "discord.js";
import type { UIComponent, UIFragment } from "../../engine";

/**
 * Props for `TextBlockComponent`.
 */
export interface TextBlockProps {
  /** Markdown text content to render */
  content: string;
}

/**
 * Renders a Discord Components V2 `TextDisplayBuilder`.
 *
 * @param props - Text block properties
 * @returns Configured `TextDisplayBuilder`
 *
 * @example
 * ```typescript
 * TextBlockComponent({ content: "# Welcome" })
 * ```
 */
export const TextBlockComponent: UIComponent<TextBlockProps> = ({ content }) =>
  new TextDisplayBuilder().setContent(content);

/**
 * Props for `DividerComponent`.
 */
export interface DividerProps {
  /** Spacing size (defaults to `SeparatorSpacingSize.Large`) */
  size?: SeparatorSpacingSize;
}

/**
 * Renders a Discord Components V2 `SeparatorBuilder`.
 *
 * Note: Adjacent or leading/trailing `DividerComponent`s are automatically
 * collapsed by `RenderEngine` during fragment normalization.
 *
 * @param props - Optional divider sizing properties
 * @returns Configured `SeparatorBuilder`
 *
 * @example
 * ```typescript
 * DividerComponent()
 * ```
 */
export const DividerComponent: UIComponent<DividerProps | void> = (props) =>
  new SeparatorBuilder().setSpacing(props?.size ?? SeparatorSpacingSize.Large);

/**
 * Props for `ActionBannerComponent`.
 */
export interface ActionBannerProps {
  /** Optional status/outcome banner text; renders `null` if undefined or empty */
  text?: string;
}

/**
 * Conditionally renders a highlighted status or roll-outcome banner block.
 * If `text` is undefined or empty, returns `null` so `RenderEngine` strips it cleanly.
 *
 * @param props - Banner text properties
 * @returns `TextDisplayBuilder` or `null`
 *
 * @example
 * ```typescript
 * ActionBannerComponent({ text: state.lastActionBanner })
 * ```
 */
export const ActionBannerComponent: UIComponent<ActionBannerProps> = ({
  text,
}): UIFragment => {
  if (!text || text.trim().length === 0) {
    return null;
  }
  return new TextDisplayBuilder().setContent(`> ${text}`);
};

/**
 * Props for `ErrorAlertComponent`.
 */
export interface ErrorAlertProps {
  /** Error message to display */
  message: string;
  /** True if caused by a `UserError`, false if an unexpected system error */
  isUserError: boolean;
}

/**
 * Renders a standardized Components V2 error alert block.
 *
 * @param props - Error message and classification
 * @returns `TextDisplayBuilder` alert node
 *
 * @example
 * ```typescript
 * ErrorAlertComponent({ message: "Invalid character name", isUserError: true })
 * ```
 */
export const ErrorAlertComponent: UIComponent<ErrorAlertProps> = ({
  message,
  isUserError,
}) =>
  new TextDisplayBuilder().setContent(isUserError ? `⚠️ ${message}` : message);

/**
 * Props for `SectionComponent`.
 */
export interface SectionProps {
  /** Markdown text content to display inside the section */
  content: string;
  /** Optional thumbnail image URL accessory displayed on the right edge */
  thumbnailUrl?: string;
}

/**
 * Checks whether a given string is a valid URL with http:, https:, or attachment: protocol.
 */
function isValidMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "attachment:"
    );
  } catch {
    return false;
  }
}

/**
 * Renders a Discord Components V2 `SectionBuilder` with text and a thumbnail accessory,
 * or falls back to `TextDisplayBuilder` if no valid thumbnail URL is provided.
 *
 * @remarks
 * Discord Components V2 strictly enforces that every `SectionBuilder` MUST have an
 * accessory (Button or Thumbnail). If no accessory is provided, serializing a `SectionBuilder`
 * throws a validation error. Hence, when `thumbnailUrl` is absent or not a valid media URL,
 * this component automatically returns a standalone `TextDisplayBuilder`.
 *
 * @param props - Section properties
 * @returns Configured `SectionBuilder` or `TextDisplayBuilder`
 *
 * @example
 * ```typescript
 * SectionComponent({
 *   content: "### Pool 7 | Hunger 2\nLucian Cross • Rolled by @Miki",
 *   thumbnailUrl: character.avatarUrl,
 * })
 * ```
 */
export const SectionComponent: UIComponent<SectionProps> = ({
  content,
  thumbnailUrl,
}) => {
  if (thumbnailUrl && isValidMediaUrl(thumbnailUrl)) {
    return new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnailUrl));
  }

  return new TextDisplayBuilder().setContent(content);
};
