/**
 * Pure Markdown transformation utilities for consumer presentation layers.
 *
 * @packageDocumentation
 */

/**
 * Strips a leading YAML frontmatter block from an MDX string.
 *
 * @param mdxContent - Raw MDX string content
 * @returns Normalized MDX body without leading YAML frontmatter
 */
export function stripMdxFrontmatter(mdxContent: string): string {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  return normalized.replace(/^---\n[\s\S]*?\n---\n?/, "");
}

/**
 * Shifts ATX Markdown heading levels by `offset` (e.g., `##` → `###` when
 * `offset = 1`) while preserving fenced code blocks intact. Clamps output
 * heading depth strictly between 1 and 6.
 *
 * @param markdown - Markdown text whose headings should be shifted
 * @param offset - Positive or negative integer heading level delta
 * @returns Markdown text with shifted heading levels
 */
export function shiftMarkdownHeadings(
  markdown: string,
  offset: number
): string {
  if (offset === 0) return markdown;

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let activeFence: string | null = null;

  return lines
    .map((line) => {
      const fenceMatch = line.match(/^(`{3,}|~{3,})/);
      if (fenceMatch && fenceMatch[1]) {
        const marker = fenceMatch[1].charAt(0);
        activeFence =
          activeFence === null
            ? marker
            : activeFence === marker
              ? null
              : activeFence;
        return line;
      }
      if (activeFence !== null) return line;

      const headingMatch = line.match(/^(#{1,6})(\s+.*)$/);
      if (!headingMatch || !headingMatch[1] || !headingMatch[2]) return line;
      const nextDepth = Math.min(
        6,
        Math.max(1, headingMatch[1].length + offset)
      );
      return `${"#".repeat(nextDepth)}${headingMatch[2]}`;
    })
    .join("\n");
}
