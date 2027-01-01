/**
 * Safe, zero-dependency Markdown renderer and heading extractor for pre-interpolated
 * `@realm/content` rule bodies.
 *
 * Escapes all raw HTML before emitting semantic markup so rule bodies and future
 * user-authored content cannot inject unsafe HTML or script elements.
 *
 * @packageDocumentation
 */

/** Heading metadata matching Starlight's `MarkdownHeading` contract. */
export interface MarkdownHeading {
  /** Heading level (2 through 6; H1 is reserved for the page title). */
  depth: number;
  /** Deterministic URL fragment slug for anchor navigation and TOC links. */
  slug: string;
  /** Plain-text heading label with inline Markdown stripped. */
  text: string;
}

/** Optional configuration controlling how `renderMarkdownToHtml` resolves links. */
export interface RenderMarkdownOptions {
  /**
   * Resolves canonical `rule:<slug>` URIs into site-relative hrefs.
   * When omitted or returning `undefined`, renders plain label text and never
   * emits a literal `rule:` href.
   */
  resolveRuleHref?: (slug: string) => string | undefined;
  /**
   * Optional override returning HTML for a dot-rating marker (e.g. to swap
   * Unicode dots for inline SVGs or images without editing any `.mdx` files).
   */
  renderDotMarker?: (dots: number) => string;
  /**
   * Whether to stamp `data-rule-slug="<slug>"` on links resolved from
   * `rule:<slug>` URIs so the hover/focus popover system can inspect them.
   * Defaults to `true`; pass `false` when rendering inside a popover card.
   */
  tagRuleLinks?: boolean;
}

/** Matches a `<RatingList />` row emitted with `linkFormat: "rule-uri"`. */
const RATING_ITEM_REGEX = /^\[([^\]]+)\]\(dots:(\d+)\)\s+([\s\S]+)$/;

/** Parsed list marker metadata for a single Markdown line. */
interface ListMarker {
  indent: number;
  type: "ul" | "ol";
  start: number;
  content: string;
}

/** Allowed URL schemes/prefixes for inline Markdown links. */
const SAFE_HREF_REGEX = /^(?:https?:\/\/|mailto:|\/|#|\.\.?\/)/i;

/**
 * Private-use Unicode sentinels prevent inline formatting regexes (`_italic_`,
 * `*bold*`) from mutating placeholder tokens or URL underscores inside HTML.
 */
const CODE_OPEN = "\uE000C";
const LINK_OPEN = "\uE000L";
const SENTINEL_CLOSE = "\uE001";
const CODE_SENTINEL_REGEX = /\uE000C(\d+)\uE001/g;
const LINK_SENTINEL_REGEX = /\uE000L(\d+)\uE001/g;

/** Escapes HTML special characters in plain text and attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Strips basic inline Markdown tokens so heading text stays readable in TOCs. */
function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .trim();
}

/**
 * Generates a URL-safe slug matching Starlight's heading anchor conventions.
 *
 * @param text - Heading text to slugify
 * @param usedSlugs - Optional duplicate tracker to keep IDs unique per page
 * @returns Unique lowercase hyphenated anchor slug
 */
export function slugifyHeading(
  text: string,
  usedSlugs?: Map<string, number>
): string {
  const plain = stripInlineMarkdown(text).toLowerCase();
  const base =
    plain
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section";
  if (!usedSlugs) return base;
  const seen = usedSlugs.get(base) ?? 0;
  usedSlugs.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${seen}`;
}

/** Validates a Markdown link destination against an explicit safe-scheme allowlist. */
function sanitizeHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  return SAFE_HREF_REGEX.test(trimmed) ? escapeHtml(trimmed) : "#";
}

/** Computes visual leading indentation width (tabs expand to 4-column stops). */
function getIndentWidth(line: string): number {
  let width = 0;
  for (let idx = 0; idx < line.length; idx += 1) {
    const ch = line[idx];
    if (ch === " ") width += 1;
    else if (ch === "\t") width += 4 - (width % 4);
    else break;
  }
  return width;
}

/** Strips up to `targetWidth` visual indentation columns from a line. */
function stripIndentWidth(line: string, targetWidth: number): string {
  let width = 0;
  let idx = 0;
  while (idx < line.length && width < targetWidth) {
    const ch = line[idx];
    if (ch === " ") width += 1;
    else if (ch === "\t") width += 4 - (width % 4);
    else break;
    idx += 1;
  }
  return line.slice(idx);
}

/** Matches an unordered (`-`, `*`, `+`) or ordered (`1.`) list item marker. */
function matchListMarker(line: string): ListMarker | null {
  const match = /^([ \t]*)(?:([-*+])|(\d+)\.)\s+(.*)$/.exec(line);
  if (!match) return null;
  const isOrdered = match[3] !== undefined;
  return {
    indent: getIndentWidth(match[1]),
    type: isOrdered ? "ol" : "ul",
    start: isOrdered ? Number(match[3]) : 1,
    content: match[4],
  };
}

/** True when `line` is indented 2+ spaces or by a tab past `baseIndent`. */
function isNestedChildIndent(line: string, baseIndent: number): boolean {
  const width = getIndentWidth(line);
  if (width >= baseIndent + 2) return true;
  const leading = /^([ \t]*)/.exec(line)?.[1] ?? "";
  return leading.includes("\t") && width > baseIndent;
}

/** Formats emphasis markers on text with code spans and links already stashed. */
function formatEmphasis(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_]+)__/g, "<strong>$1</strong>")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>")
    .replace(/(?<!_)_([^_\n]+)_(?!_)/g, "<em>$1</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>");
}

/** Converts inline Markdown (code, links, emphasis) into sanitized HTML. */
function renderInline(raw: string, options?: RenderMarkdownOptions): string {
  // Stash code spans first behind PUA sentinels so `_`/`*` inside code stay literal.
  const codeSpans: string[] = [];
  const withCode = raw.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `${CODE_OPEN}${idx}${SENTINEL_CLOSE}`;
  });

  // Escape remaining text and stash rendered links so underscores in hrefs stay intact.
  const links: string[] = [];
  let html = escapeHtml(withCode).replace(
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,
    (_m, rawLabel: string, rawHref: string) => {
      const label = formatEmphasis(rawLabel);
      const href = rawHref.replaceAll("&amp;", "&").trim();
      let safeUrl: string;
      let ruleSlugAttr = "";
      if (href.toLowerCase().startsWith("rule:")) {
        const ruleSlug = href.slice(5);
        const resolved = options?.resolveRuleHref?.(ruleSlug)?.trim();
        // Never emit a literal `rule:` URI when unresolved.
        if (!resolved || !SAFE_HREF_REGEX.test(resolved)) return label;
        safeUrl = escapeHtml(resolved);
        if (options?.tagRuleLinks !== false) {
          ruleSlugAttr = ` data-rule-slug="${escapeHtml(ruleSlug)}"`;
        }
      } else {
        safeUrl = sanitizeHref(href);
      }
      const idx = links.length;
      links.push(`<a href="${safeUrl}"${ruleSlugAttr}>${label}</a>`);
      return `${LINK_OPEN}${idx}${SENTINEL_CLOSE}`;
    }
  );

  html = formatEmphasis(html);
  html = html.replace(
    LINK_SENTINEL_REGEX,
    (_m, i: string) => links[Number(i)] ?? ""
  );
  return html.replace(
    CODE_SENTINEL_REGEX,
    (_m, i: string) => codeSpans[Number(i)] ?? ""
  );
}

/** Checks whether a line looks like a GFM table separator row. */
function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.includes("|") &&
    /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed)
  );
}

/** Splits a GFM pipe table row into trimmed cell strings. */
function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** Checks whether a line starts a new block construct that terminates a paragraph. */
function isBlockBoundary(line: string, nextLine: string | undefined): boolean {
  const trimmed = line.trim();
  if (trimmed === "") return true;
  if (/^(?:#{1,6}\s+|```|>\s?|[-*+]\s+|\d+\.\s+)/.test(trimmed)) return true;
  if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) return true;
  return (
    trimmed.includes("|") &&
    nextLine !== undefined &&
    isTableSeparatorLine(nextLine)
  );
}

/**
 * Renders one `<li>`, dedenting child blocks so relative list nesting stays
 * intact across arbitrarily deep `<ul>`/`<ol>` hierarchies.
 */
function renderListItem(
  firstLine: string,
  continuations: readonly string[],
  options?: RenderMarkdownOptions
): string {
  if (continuations.length === 0) {
    return `<li>${renderInline(firstLine, options)}</li>`;
  }

  let minIndent = Infinity;
  for (const raw of continuations) {
    if (raw.trim() !== "") minIndent = Math.min(minIndent, getIndentWidth(raw));
  }
  const dedent = Number.isFinite(minIndent) ? minIndent : 0;
  const lines = continuations.map((raw) =>
    raw.trim() === "" ? "" : stripIndentWidth(raw, dedent)
  );

  // Merge wrapped plain-text lines onto the opening item text when no blank line separates them.
  const leadParts = [firstLine.trim()];
  let bodyStart = 0;
  while (
    bodyStart < lines.length &&
    lines[bodyStart].trim() !== "" &&
    !isBlockBoundary(lines[bodyStart], lines[bodyStart + 1])
  ) {
    leadParts.push(lines[bodyStart].trim());
    bodyStart += 1;
  }

  const leadHtml = renderInline(leadParts.join(" "), options);
  const rest = lines.slice(bodyStart).join("\n").trim();
  if (!rest) return `<li>${leadHtml}</li>`;

  const hasBlank = lines[bodyStart]?.trim() === "";
  const childHtml = renderMarkdownToHtml(rest, options);
  return hasBlank &&
    !childHtml.startsWith("<ul") &&
    !childHtml.startsWith("<ol")
    ? `<li><p>${leadHtml}</p>\n${childHtml}</li>`
    : `<li>${leadHtml}\n${childHtml}</li>`;
}

/** Parses a contiguous `<ul>`/`<ol>` block with recursive nested list support. */
function parseListBlock(
  lines: readonly string[],
  startIndex: number,
  options?: RenderMarkdownOptions
): { html: string; nextIndex: number } {
  const first = matchListMarker(lines[startIndex]);
  if (!first) return { html: "", nextIndex: startIndex + 1 };

  const { indent: baseIndent, type: listType, start } = first;
  const items: string[] = [];
  const rawRatingRows: Array<{ dots: number; marker: string; text: string }> =
    [];
  let allRatings = listType === "ul";
  let i = startIndex;

  while (i < lines.length) {
    const marker = matchListMarker(lines[i]);
    if (!marker || marker.indent !== baseIndent || marker.type !== listType) {
      break;
    }
    const continuations: string[] = [];
    i += 1;
    while (i < lines.length) {
      const current = lines[i];
      if (current.trim() === "") {
        let peek = i + 1;
        while (peek < lines.length && lines[peek].trim() === "") peek += 1;
        if (
          peek < lines.length &&
          isNestedChildIndent(lines[peek], baseIndent)
        ) {
          continuations.push("");
          i += 1;
          continue;
        }
        i = peek;
        break;
      }
      const currentMarker = matchListMarker(current);
      if (currentMarker && !isNestedChildIndent(current, baseIndent)) break;
      if (isNestedChildIndent(current, baseIndent)) {
        continuations.push(current);
        i += 1;
      } else if (!isBlockBoundary(current, lines[i + 1])) {
        continuations.push(current.trim());
        i += 1;
      } else break;
    }
    if (allRatings && continuations.length === 0) {
      const ratingMatch = RATING_ITEM_REGEX.exec(marker.content);
      if (ratingMatch) {
        rawRatingRows.push({
          marker: ratingMatch[1],
          dots: Number.parseInt(ratingMatch[2], 10),
          text: ratingMatch[3],
        });
      } else {
        allRatings = false;
      }
    } else {
      allRatings = false;
    }
    items.push(renderListItem(marker.content, continuations, options));
  }

  const startAttr = listType === "ol" && start !== 1 ? ` start="${start}"` : "";

  // Render pure `<RatingList />` blocks as a bulletless right-aligned grid list.
  if (
    allRatings &&
    rawRatingRows.length > 0 &&
    rawRatingRows.length === items.length
  ) {
    const rowsHtml = rawRatingRows
      .map((row) => {
        const ariaLabel = row.dots === 1 ? "1 dot" : `${row.dots} dots`;
        const markerHtml = options?.renderDotMarker
          ? options.renderDotMarker(row.dots)
          : escapeHtml(row.marker);
        const textHtml = renderInline(row.text, options);
        return `<li class="rod-rating-list__item"><span class="rod-rating-list__dots" data-dots="${row.dots}" aria-label="${ariaLabel}">${markerHtml}</span><span class="rod-rating-list__text">${textHtml}</span></li>`;
      })
      .join("");
    return {
      html: `<ul class="rod-rating-list not-content">${rowsHtml}</ul>`,
      nextIndex: i,
    };
  }

  return {
    html: `<${listType}${startAttr}>${items.join("")}</${listType}>`,
    nextIndex: i,
  };
}

/**
 * Extracts ATX headings (`##`–`######`) from Markdown for Starlight's TOC sidebar.
 *
 * @param markdown - Markdown source text (after any heading-level shifting)
 * @returns Ordered list of headings with unique anchor slugs
 */
export function extractMarkdownHeadings(markdown: string): MarkdownHeading[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const headings: MarkdownHeading[] = [];
  const usedSlugs = new Map<string, number>();
  let inFence = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line.trim());
    if (!match) continue;
    headings.push({
      depth: match[1].length,
      slug: slugifyHeading(match[2], usedSlugs),
      text: stripInlineMarkdown(match[2]),
    });
  }
  return headings;
}

/**
 * Renders pre-interpolated CommonMark/GFM Markdown into escaped, safe HTML.
 *
 * @param markdown - Pre-interpolated Markdown string from `@realm/content`
 * @param options - Optional link resolution settings for `rule:<slug>` URIs
 * @returns Sanitized HTML markup ready for Astro `set:html`
 */
export function renderMarkdownToHtml(
  markdown: string,
  options?: RenderMarkdownOptions
): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  const usedSlugs = new Map<string, number>();
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed === "") {
      i += 1;
      continue;
    }

    // Fenced code blocks.
    const fence = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fence) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const cls = fence[1] ? ` class="language-${escapeHtml(fence[1])}"` : "";
      blocks.push(
        `<pre><code${cls}>${escapeHtml(codeLines.join("\n"))}</code></pre>`
      );
      continue;
    }

    // ATX headings with deterministic anchor IDs.
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const slug = slugifyHeading(heading[2], usedSlugs);
      blocks.push(
        `<h${level} id="${escapeHtml(slug)}">${renderInline(heading[2], options)}</h${level}>`
      );
      i += 1;
      continue;
    }

    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push("<hr />");
      i += 1;
      continue;
    }

    // GFM tables.
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      const thead = headers
        .map((c) => `<th>${renderInline(c, options)}</th>`)
        .join("");
      const tbody = rows
        .map(
          (r) =>
            `<tr>${headers.map((_, ci) => `<td>${renderInline(r[ci] ?? "", options)}</td>`).join("")}</tr>`
        )
        .join("");
      blocks.push(
        `<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`
      );
      continue;
    }

    // Blockquotes (recursive so lists/bold inside quotes stay formatted).
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        `<blockquote>${renderMarkdownToHtml(quoteLines.join("\n"), options)}</blockquote>`
      );
      continue;
    }

    // Ordered and unordered lists with recursive nested-list support.
    if (matchListMarker(line)) {
      const parsed = parseListBlock(lines, i, options);
      blocks.push(parsed.html);
      i = parsed.nextIndex;
      continue;
    }

    const paraLines = [trimmed];
    i += 1;
    while (i < lines.length && !isBlockBoundary(lines[i], lines[i + 1])) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${renderInline(paraLines.join(" "), options)}</p>`);
  }

  return blocks.join("\n");
}
