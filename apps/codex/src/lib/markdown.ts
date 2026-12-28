/**
 * Safe, zero-dependency Markdown renderer and heading extractor for pre-interpolated
 * `@realm/content` rule bodies.
 *
 * Escapes all raw HTML before emitting semantic markup so rule bodies and future
 * user-authored content cannot inject unsafe HTML or script elements.
 *
 * @packageDocumentation
 */

/**
 * Heading metadata matching Starlight's `MarkdownHeading` contract.
 */
export interface MarkdownHeading {
  /** Heading level (2 through 6; H1 is reserved for the page title). */
  depth: number;
  /** Deterministic URL fragment slug for anchor navigation and TOC links. */
  slug: string;
  /** Plain-text heading label with inline Markdown stripped. */
  text: string;
}

/** Allowed URL schemes/prefixes for inline Markdown links. */
const SAFE_HREF_REGEX = /^(?:https?:\/\/|mailto:|\/|#|\.\.?\/)/i;

/**
 * Escapes HTML special characters in plain text and attribute values.
 *
 * @param value - Untrusted text string to escape
 * @returns HTML-safe escaped string
 */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Strips basic inline Markdown tokens so heading text stays readable in TOCs.
 */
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

  if (!usedSlugs) {
    return base;
  }

  const seen = usedSlugs.get(base) ?? 0;
  usedSlugs.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${seen}`;
}

/**
 * Validates a Markdown link destination against an explicit safe-scheme allowlist.
 */
function sanitizeHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (SAFE_HREF_REGEX.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return "#";
}

/**
 * Converts inline Markdown (code, links, bold, italic, strikethrough) into safe HTML.
 */
function renderInline(raw: string): string {
  // Stash inline code spans first so asterisks/brackets inside code stay literal.
  const codeSpans: string[] = [];
  const withPlaceholders = raw.replace(/`([^`]+)`/g, (_match, code: string) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `@@ROD_CODE_${idx}@@`;
  });

  // Escape the remaining text before inserting controlled formatting tags.
  let html = escapeHtml(withPlaceholders);

  html = html.replace(
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,
    (_match, label: string, href: string) => {
      const safeUrl = sanitizeHref(href.replaceAll("&amp;", "&"));
      return `<a href="${safeUrl}">${label}</a>`;
    }
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/(?<!_)_([^_\n]+)_(?!_)/g, "<em>$1</em>");
  html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");

  return html.replace(
    /@@ROD_CODE_(\d+)@@/g,
    (_match, idx: string) => codeSpans[Number(idx)] ?? ""
  );
}

/** Checks whether a line looks like a GFM table separator row (e.g. `| --- | :---: |`). */
function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.includes("|") &&
    /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed)
  );
}

/** Splits a GFM pipe table row into trimmed cell strings. */
function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

/** Checks whether a line starts a new block construct that terminates a paragraph. */
function isBlockBoundary(line: string, nextLine: string | undefined): boolean {
  const trimmed = line.trim();
  if (trimmed === "") return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^```/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^[-*+]\s+/.test(trimmed)) return true;
  if (/^\d+\.\s+/.test(trimmed)) return true;
  if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) return true;
  if (
    trimmed.includes("|") &&
    nextLine !== undefined &&
    isTableSeparatorLine(nextLine)
  ) {
    return true;
  }
  return false;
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

    const depth = match[1].length;
    const rawText = match[2];
    headings.push({
      depth,
      slug: slugifyHeading(rawText, usedSlugs),
      text: stripInlineMarkdown(rawText),
    });
  }

  return headings;
}

/**
 * Renders pre-interpolated CommonMark/GFM Markdown into escaped, safe HTML.
 *
 * @param markdown - Pre-interpolated Markdown string from `@realm/content`
 * @returns Sanitized HTML markup ready for Astro `set:html`
 */
export function renderMarkdownToHtml(markdown: string): string {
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
    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1];
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : "";
      blocks.push(
        `<pre><code${classAttr}>${escapeHtml(codeLines.join("\n"))}</code></pre>`
      );
      continue;
    }

    // ATX headings with deterministic anchor IDs.
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const slug = slugifyHeading(text, usedSlugs);
      blocks.push(
        `<h${level} id="${escapeHtml(slug)}">${renderInline(text)}</h${level}>`
      );
      i += 1;
      continue;
    }

    // Horizontal rules.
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
        .map((cell) => `<th>${renderInline(cell)}</th>`)
        .join("");
      const tbody = rows
        .map((row) => {
          const cells = headers
            .map((_, colIdx) => `<td>${renderInline(row[colIdx] ?? "")}</td>`)
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");
      blocks.push(
        `<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`
      );
      continue;
    }

    // Blockquotes (recursively render inner lines so lists/bold stay formatted).
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        `<blockquote>${renderMarkdownToHtml(quoteLines.join("\n"))}</blockquote>`
      );
      continue;
    }

    // Unordered lists.
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`
      );
      continue;
    }

    // Ordered lists.
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`
      );
      continue;
    }

    // Standard paragraph collecting contiguous non-boundary lines.
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length && !isBlockBoundary(lines[i], lines[i + 1])) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${renderInline(paraLines.join(" "))}</p>`);
  }

  return blocks.join("\n");
}
