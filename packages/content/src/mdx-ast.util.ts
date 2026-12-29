/**
 * Framework-agnostic, zero-`eval` MDX AST parser, validator, frontmatter
 * interpolator, and heading shifter for `@realm/content`.
 *
 * Uses `unified` + `remark-parse` + `remark-mdx` + `remark-frontmatter` +
 * `remark-gfm` to reject `import`/`export`, `#` H1 headings, raw HTML,
 * unknown JSX tags, and arbitrary JS expressions.
 *
 * @packageDocumentation
 */

import { RealmError } from "@realm/common";
import type { RuleSlug } from "@realm/common";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { ALLOWED_MDX_TAGS, validateAndRenderMdxTag } from "./mdx-tags.util";
import type { RenderMdxOptions } from "./mdx-tags.util";
import { shiftMarkdownHeadings, stripMdxFrontmatter } from "./markdown.util";

export { ALLOWED_MDX_TAGS, shiftMarkdownHeadings, stripMdxFrontmatter };
export type { RenderMdxOptions };

/** Constrains MDX expressions to read-only `frontmatter.*` dot/index paths. */
const FRONTMATTER_EXPR_REGEX = /^frontmatter(?:\.[a-zA-Z0-9_]+|\[\d+\])+$/;

/** Structural position metadata produced by `remark-parse` / `remark-mdx`. */
interface AstPosition {
  start?: { offset?: number };
  end?: { offset?: number };
}

/** Structural representation of an MDX JSX attribute expression value. */
interface AstJsxAttributeExpression {
  type: "mdxJsxAttributeValueExpression";
  value: string;
}

/** Structural representation of an MDX JSX attribute node. */
interface AstJsxAttribute {
  type: "mdxJsxAttribute" | "mdxJsxExpressionAttribute";
  name?: string;
  value?: string | AstJsxAttributeExpression | null;
}

/** Structural representation of an mdast/MDX AST node. */
interface AstNode {
  type: string;
  value?: string;
  depth?: number;
  name?: string | null;
  attributes?: AstJsxAttribute[];
  children?: AstNode[];
  position?: AstPosition;
}

/** Source replacement span spliced back into raw MDX to preserve Markdown. */
interface SourceReplacement {
  start: number;
  end: number;
  text: string;
}

/**
 * Diagnostic summary returned after validating an MDX body against frontmatter.
 */
export interface MdxValidationResult {
  /** Stripped MDX body (without leading YAML frontmatter block). */
  body: string;
  /** Validated canonical slugs referenced via `<RuleLink slug="..." />`. */
  ruleLinks: RuleSlug[];
  /** Deduplicated `frontmatter.*` expression paths referenced in the body. */
  frontmatterPaths: string[];
  /** Pure formatting tag names encountered in the body. */
  usedTags: string[];
}

/** Builds the shared `unified` MDX parser pipeline with zero evaluation hooks. */
function createMdxParser() {
  return unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkFrontmatter, ["yaml"])
    .use(remarkGfm);
}

/** Type guard verifying an unknown AST value is a structural `AstNode`. */
function isAstNode(value: unknown): value is AstNode {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string"
  );
}

/** Parses raw MDX content into an AST, wrapping syntax errors as `RealmError`. */
function parseMdxTree(mdxContent: string, sourceName: string): AstNode {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  try {
    const tree: unknown = createMdxParser().parse(normalized);
    if (!isAstNode(tree)) {
      throw new RealmError(
        `MDX parser returned an invalid AST for ${sourceName}`
      );
    }
    return tree;
  } catch (error) {
    if (error instanceof RealmError) {
      throw error;
    }
    throw new RealmError(`Failed to parse MDX syntax in ${sourceName}`, {
      fields: {
        file: sourceName,
        error: error instanceof Error ? error.message : String(error),
      },
    });
  }
}

/**
 * Resolves a validated `frontmatter.<dot.path>` expression against frontmatter,
 * supporting property keys and numeric array indices like `[0]`.
 *
 * @param expression - Expression string matching `FRONTMATTER_EXPR_REGEX`
 * @param frontmatter - Validated frontmatter object
 * @param sourceName - File identifier used for error reporting
 * @returns Resolved value (scalar, array, or object for pure tag attributes)
 * @throws {RealmError} If expression syntax is invalid or resolves to `undefined`
 */
export function resolveFrontmatterPath(
  expression: string,
  frontmatter: Record<string, unknown>,
  sourceName = "unknown.mdx",
  options: { allowUndefined?: boolean } = {}
): unknown {
  const trimmed = expression.trim();
  if (!FRONTMATTER_EXPR_REGEX.test(trimmed)) {
    throw new RealmError(
      `Disallowed MDX expression '{${trimmed}}' in ${sourceName}: only read-only frontmatter.* paths are permitted`,
      { fields: { file: sourceName, expression: trimmed } }
    );
  }

  const remainder = trimmed.slice("frontmatter".length);
  const tokens: Array<string | number> = [];
  const segmentRegex = /\.([a-zA-Z0-9_]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null = segmentRegex.exec(remainder);
  while (match !== null) {
    if (match[1] !== undefined) {
      tokens.push(match[1]);
    } else if (match[2] !== undefined) {
      tokens.push(Number.parseInt(match[2], 10));
    }
    match = segmentRegex.exec(remainder);
  }

  let current: unknown = frontmatter;
  for (const token of tokens) {
    if (typeof token === "number") {
      if (!Array.isArray(current) || token >= current.length) {
        if (options.allowUndefined) return undefined;
        throw new RealmError(
          `Unresolved frontmatter placeholder '{${trimmed}}' in ${sourceName}`,
          { fields: { file: sourceName, expression: trimmed } }
        );
      }
      current = current[token];
      continue;
    }

    if (
      typeof current !== "object" ||
      current === null ||
      Array.isArray(current) ||
      !(token in current)
    ) {
      if (options.allowUndefined) return undefined;
      throw new RealmError(
        `Unresolved frontmatter placeholder '{${trimmed}}' in ${sourceName}`,
        { fields: { file: sourceName, expression: trimmed } }
      );
    }
    current = (current as Record<string, unknown>)[token];
  }

  if (current === undefined) {
    if (options.allowUndefined) return undefined;
    throw new RealmError(
      `Unresolved frontmatter placeholder '{${trimmed}}' in ${sourceName}`,
      { fields: { file: sourceName, expression: trimmed } }
    );
  }

  return current;
}

/** Ensures standalone `{frontmatter.*}` expressions render only scalar values. */
function formatScalarValue(
  value: unknown,
  expression: string,
  sourceName: string
): string {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  throw new RealmError(
    `MDX placeholder '{${expression}}' in ${sourceName} must resolve to a scalar value`,
    {
      fields: {
        file: sourceName,
        expression,
        resolvedType: value === null ? "null" : typeof value,
      },
    }
  );
}

/** Resolves JSX attributes to string literals or `frontmatter.*` values. */
function readTagAttributes(
  node: AstNode,
  tagName: string,
  frontmatter: Record<string, unknown>,
  sourceName: string,
  frontmatterPaths: Set<string>
): Map<string, unknown> {
  const result = new Map<string, unknown>();
  for (const attr of node.attributes ?? []) {
    if (attr.type === "mdxJsxExpressionAttribute" || !attr.name) {
      throw new RealmError(
        `Disallowed spread or unnamed attribute on <${tagName}> in ${sourceName}`,
        { fields: { file: sourceName, tag: tagName } }
      );
    }
    if (typeof attr.value === "string") {
      result.set(attr.name, attr.value);
      continue;
    }
    if (
      attr.value !== null &&
      attr.value !== undefined &&
      attr.value.type === "mdxJsxAttributeValueExpression"
    ) {
      // Optional tag props bound to frontmatter paths may legitimately be omitted.
      const allowUndefined =
        (tagName === "SourceList" && attr.name === "errata") ||
        (tagName === "Plural" && attr.name === "zero") ||
        (tagName === "Callout" && attr.name === "title") ||
        (tagName === "RuleLink" && attr.name === "label");
      const expr = attr.value.value.trim();
      frontmatterPaths.add(expr);
      result.set(
        attr.name,
        resolveFrontmatterPath(expr, frontmatter, sourceName, {
          allowUndefined,
        })
      );
      continue;
    }
    throw new RealmError(
      `Unsupported shorthand attribute '${attr.name}' on <${tagName}> in ${sourceName}`,
      { fields: { file: sourceName, tag: tagName, attribute: attr.name } }
    );
  }
  return result;
}

/** Applies already-computed descendant replacements inside a JSX element body. */
function renderInnerSlice(
  source: string,
  node: AstNode,
  descendants: readonly SourceReplacement[]
): string {
  const children = node.children ?? [];
  if (children.length === 0) return "";
  const firstOffset = children[0]?.position?.start?.offset;
  const lastOffset = children[children.length - 1]?.position?.end?.offset;
  if (firstOffset === undefined || lastOffset === undefined) return "";

  let slice = source.slice(firstOffset, lastOffset);
  for (const rep of [...descendants].sort((a, b) => b.start - a.start)) {
    const relStart = rep.start - firstOffset;
    const relEnd = rep.end - firstOffset;
    if (relStart >= 0 && relEnd <= slice.length) {
      slice = slice.slice(0, relStart) + rep.text + slice.slice(relEnd);
    }
  }
  return slice;
}

/** Recursively validates AST nodes and gathers source replacement spans. */
function walkAndCollect(
  node: AstNode,
  rawSource: string,
  frontmatter: Record<string, unknown>,
  sourceName: string,
  ruleLinks: Set<RuleSlug>,
  frontmatterPaths: Set<string>,
  usedTags: Set<string>,
  options: RenderMdxOptions
): SourceReplacement[] {
  if (node.type === "yaml") return [];

  if (node.type === "mdxjsEsm") {
    throw new RealmError(
      `Disallowed import/export statement in MDX body of ${sourceName}`,
      { fields: { file: sourceName, nodeType: node.type } }
    );
  }
  if (node.type === "html") {
    throw new RealmError(
      `Disallowed raw HTML block in MDX body of ${sourceName}`,
      { fields: { file: sourceName, nodeType: node.type } }
    );
  }
  if (node.type === "heading" && node.depth === 1) {
    throw new RealmError(
      `Disallowed H1 ('#') heading in MDX body of ${sourceName}: start bodies at '##'`,
      { fields: { file: sourceName } }
    );
  }

  if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
    const expr = (node.value ?? "").trim();
    frontmatterPaths.add(expr);
    const resolved = resolveFrontmatterPath(expr, frontmatter, sourceName);
    const text = formatScalarValue(resolved, expr, sourceName);
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    return start !== undefined && end !== undefined
      ? [{ start, end, text }]
      : [];
  }

  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    const tagName = node.name;
    if (!tagName || !ALLOWED_MDX_TAGS.has(tagName)) {
      throw new RealmError(
        `Disallowed MDX JSX tag '<${tagName ?? "Fragment"}>' in ${sourceName}`,
        { fields: { file: sourceName, tag: tagName ?? "Fragment" } }
      );
    }
    const childReplacements = (node.children ?? []).flatMap((child) =>
      walkAndCollect(
        child,
        rawSource,
        frontmatter,
        sourceName,
        ruleLinks,
        frontmatterPaths,
        usedTags,
        options
      )
    );
    usedTags.add(tagName);
    const attrs = readTagAttributes(
      node,
      tagName,
      frontmatter,
      sourceName,
      frontmatterPaths
    );
    const inner = renderInnerSlice(rawSource, node, childReplacements);
    const rendered = validateAndRenderMdxTag(
      tagName,
      attrs,
      sourceName,
      ruleLinks,
      inner,
      options
    );
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    return start !== undefined && end !== undefined
      ? [{ start, end, text: rendered }]
      : [];
  }

  return (node.children ?? []).flatMap((child) =>
    walkAndCollect(
      child,
      rawSource,
      frontmatter,
      sourceName,
      ruleLinks,
      frontmatterPaths,
      usedTags,
      options
    )
  );
}

/**
 * Validates an MDX document body against strict framework-agnostic AST rules
 * and its validated frontmatter object, returning collected references.
 *
 * @param mdxContent - Raw MDX content (with or without leading YAML frontmatter)
 * @param frontmatter - Validated frontmatter object supplying placeholder values
 * @param sourceName - Identifier or filename used in error messages
 * @returns Validation summary containing stripped body, rule links, paths, and tags
 * @throws {RealmError} On disallowed syntax, unknown tags, or broken placeholders
 */
export function validateMdxAst(
  mdxContent: string,
  frontmatter: Record<string, unknown>,
  sourceName = "unknown.mdx"
): MdxValidationResult {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  const tree = parseMdxTree(normalized, sourceName);
  const ruleLinks = new Set<RuleSlug>();
  const frontmatterPaths = new Set<string>();
  const usedTags = new Set<string>();

  walkAndCollect(
    tree,
    normalized,
    frontmatter,
    sourceName,
    ruleLinks,
    frontmatterPaths,
    usedTags,
    {}
  );

  return {
    body: stripMdxFrontmatter(normalized).trim(),
    ruleLinks: Array.from(ruleLinks),
    frontmatterPaths: Array.from(frontmatterPaths),
    usedTags: Array.from(usedTags),
  };
}

/**
 * Validates an MDX document body and deterministically interpolates all
 * `{frontmatter.<path>}` placeholders and whitelisted pure tags into clean Markdown.
 *
 * @param mdxContent - Raw MDX content (with or without leading YAML frontmatter)
 * @param frontmatter - Validated frontmatter object supplying placeholder values
 * @param sourceName - Identifier or filename used in error messages
 * @param options - Optional tag rendering hooks (e.g., rule slug name lookup)
 * @returns Clean, interpolated Markdown string with zero JSX or expressions
 * @throws {RealmError} On disallowed syntax, unknown tags, or broken placeholders
 */
export function renderMdxToMarkdown(
  mdxContent: string,
  frontmatter: Record<string, unknown>,
  sourceName = "unknown.mdx",
  options: RenderMdxOptions = {}
): string {
  const normalized = mdxContent.replace(/\r\n/g, "\n");
  const tree = parseMdxTree(normalized, sourceName);
  const replacements = walkAndCollect(
    tree,
    normalized,
    frontmatter,
    sourceName,
    new Set<RuleSlug>(),
    new Set<string>(),
    new Set<string>(),
    options
  );

  const yamlNode = (tree.children ?? []).find((child) => child.type === "yaml");
  const bodyStart = yamlNode?.position?.end?.offset ?? 0;

  let output = normalized;
  for (const rep of [...replacements].sort((a, b) => b.start - a.start)) {
    output = output.slice(0, rep.start) + rep.text + output.slice(rep.end);
  }
  return output.slice(bodyStart).trim();
}
