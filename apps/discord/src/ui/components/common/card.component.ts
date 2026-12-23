import {
  ActionRowBuilder,
  ContainerBuilder,
  FileBuilder,
  MediaGalleryBuilder,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder,
} from "discord.js";
import { normalizeFragment } from "../../engine/fragment-normalizer.util";
import type { UINode } from "../../engine/render-engine.types";
import type { UIComponent, UIFragment } from "../../engine";

/**
 * Props for `CardComponent`.
 */
export interface CardProps {
  /** Optional hex or integer accent color (e.g. `0x2ecc71`, `0xd4af37`, `0xcd0e0e`) */
  accentColor?: number;
  /** Inner UI fragment, nodes, or array of components to wrap inside the container card */
  body: UIFragment;
}

/**
 * Renders a Discord Components V2 `ContainerBuilder` (the modern card / embed container).
 *
 * `CardComponent` wraps child text displays, sections, separators, and action rows
 * inside a sleek, bordered card with an optional colored accent bar.
 *
 * @param props - Card container properties
 * @returns Configured `ContainerBuilder`
 *
 * @example
 * ```typescript
 * CardComponent({
 *   accentColor: 0x2ecc71,
 *   body: [
 *     SectionComponent({ content: "### Title" }),
 *     TextBlockComponent({ content: "Body text" }),
 *   ],
 * })
 * ```
 */
export const CardComponent: UIComponent<CardProps> = ({
  accentColor,
  body,
}) => {
  const container = new ContainerBuilder();

  if (accentColor !== undefined) {
    container.setAccentColor(accentColor);
  }

  const nodes: UINode[] = normalizeFragment(body);

  for (const node of nodes) {
    if (node instanceof TextDisplayBuilder) {
      container.addTextDisplayComponents(node);
    } else if (node instanceof SectionBuilder) {
      if (!node.accessory) {
        for (const child of node.components) {
          if (child instanceof TextDisplayBuilder) {
            container.addTextDisplayComponents(child);
          }
        }
      } else {
        container.addSectionComponents(node);
      }
    } else if (node instanceof SeparatorBuilder) {
      container.addSeparatorComponents(node);
    } else if (node instanceof ActionRowBuilder) {
      container.addActionRowComponents(node);
    } else if (node instanceof MediaGalleryBuilder) {
      container.addMediaGalleryComponents(node);
    } else if (node instanceof FileBuilder) {
      container.addFileComponents(node);
    }
  }

  return container;
};
