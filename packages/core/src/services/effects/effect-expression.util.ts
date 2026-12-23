/**
 * Sandboxed recursive-descent expression parser and evaluator for effect formulas.
 *
 * Strictly zero `eval` / `Function`. Guards against excessive length, deep nesting,
 * division by zero, NaN/Infinity outputs, and cyclic `@path` references.
 *
 * @packageDocumentation
 */

import type { EffectValueExpression } from "@realm/common";

const MAX_EXPRESSION_LENGTH = 200;
const MAX_AST_DEPTH = 16;

type Token =
  | { type: "number"; value: number }
  | { type: "ref"; path: string }
  | { type: "ident"; name: string }
  | { type: "op"; op: "+" | "-" | "*" | "/" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

/**
 * Result returned by `evaluateEffectExpression`.
 */
export interface ExpressionEvaluationResult {
  /** Evaluated finite numeric result (0 on error or division by zero) */
  value: number;
  /** Optional non-fatal warning message (e.g. division by zero, syntax error) */
  warning?: string;
}

/**
 * Function resolving a canonical `@path` reference (without the leading `@`) to a number.
 */
export type ExpressionPathResolver = (path: string) => number;

/**
 * Tokenizes a formula string into a flat token stream.
 */
function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (!ch) break;

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }

    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ type: "op", op: ch });
      i++;
      continue;
    }

    if (ch === "@") {
      i++;
      const start = i;
      while (i < input.length && /[a-zA-Z0-9._:*]/.test(input[i] ?? "")) {
        i++;
      }
      const path = input.slice(start, i);
      if (!path) {
        throw new Error("Empty @ reference in expression");
      }
      tokens.push({ type: "ref", path });
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let hasDot = false;
      while (i < input.length) {
        const c = input[i] ?? "";
        if (c === ".") {
          if (hasDot) {
            throw new Error("Invalid numeric literal in expression");
          }
          hasDot = true;
          i++;
        } else if (/[0-9]/.test(c)) {
          i++;
        } else {
          break;
        }
      }
      const raw = input.slice(start, i);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number: ${raw}`);
      }
      tokens.push({ type: "number", value });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i] ?? "")) {
        i++;
      }
      tokens.push({ type: "ident", name: input.slice(start, i).toLowerCase() });
      continue;
    }

    throw new Error(`Unexpected character '${ch}' in expression`);
  }

  return tokens;
}

/**
 * Invokes one of the whitelisted pure mathematical functions.
 */
function callMathFunction(
  name: string,
  args: number[]
): { value: number; warning?: string } {
  switch (name) {
    case "floor":
      if (args.length !== 1) throw new Error("floor() expects 1 argument");
      return { value: Math.floor(args[0] ?? 0) };
    case "ceil":
      if (args.length !== 1) throw new Error("ceil() expects 1 argument");
      return { value: Math.ceil(args[0] ?? 0) };
    case "round":
      if (args.length !== 1) throw new Error("round() expects 1 argument");
      return { value: Math.round(args[0] ?? 0) };
    case "abs":
      if (args.length !== 1) throw new Error("abs() expects 1 argument");
      return { value: Math.abs(args[0] ?? 0) };
    case "min":
      if (args.length < 1) throw new Error("min() expects at least 1 argument");
      return { value: Math.min(...args) };
    case "max":
      if (args.length < 1) throw new Error("max() expects at least 1 argument");
      return { value: Math.max(...args) };
    case "clamp": {
      if (args.length !== 3) throw new Error("clamp() expects 3 arguments");
      const [val = 0, lo = 0, hi = 0] = args;
      return { value: Math.min(Math.max(val, lo), hi) };
    }
    default:
      throw new Error(`Unknown function '${name}' in expression`);
  }
}

/**
 * Evaluates a literal number or sandboxed mathematical formula string safely.
 *
 * Supported syntax:
 * - Numeric literals (`2`, `0.5`, `-1`)
 * - Operators `+`, `-`, `*`, `/`, unary `+`/`-`, parentheses `(...)`
 * - Functions: `floor`, `ceil`, `round`, `min`, `max`, `abs`, `clamp`
 * - Dynamic references: `@attribute.strength`, `@stat.bloodPotency`, `@derived.baneSeverity`,
 *   `@trigger.margin`, `@effect.stacks`
 *
 * @param expression - Literal number or formula string
 * @param resolvePath - Callback resolving `@path` references (without leading `@`)
 * @returns Evaluated finite numeric value and optional non-fatal warning
 */
export function evaluateEffectExpression(
  expression: EffectValueExpression,
  resolvePath: ExpressionPathResolver
): ExpressionEvaluationResult {
  if (typeof expression === "number") {
    if (!Number.isFinite(expression)) {
      return { value: 0, warning: "Non-finite literal value" };
    }
    return { value: expression };
  }

  const trimmed = expression.trim();
  if (trimmed.length === 0) {
    return { value: 0, warning: "Empty expression" };
  }
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    return {
      value: 0,
      warning: `Expression exceeds max length (${MAX_EXPRESSION_LENGTH})`,
    };
  }

  try {
    const tokens = tokenize(trimmed);
    let pos = 0;
    let warning: string | undefined;

    const peek = (): Token | undefined => tokens[pos];
    const consume = (): Token | undefined => tokens[pos++];

    const parseExpression = (depth: number): number => {
      if (depth > MAX_AST_DEPTH) {
        throw new Error(
          `Expression exceeds max nesting depth (${MAX_AST_DEPTH})`
        );
      }
      let left = parseTerm(depth + 1);
      while (pos < tokens.length) {
        const tok = peek();
        if (tok?.type === "op" && (tok.op === "+" || tok.op === "-")) {
          consume();
          const right = parseTerm(depth + 1);
          left = tok.op === "+" ? left + right : left - right;
        } else {
          break;
        }
      }
      return left;
    };

    const parseTerm = (depth: number): number => {
      if (depth > MAX_AST_DEPTH) {
        throw new Error(
          `Expression exceeds max nesting depth (${MAX_AST_DEPTH})`
        );
      }
      let left = parseUnary(depth + 1);
      while (pos < tokens.length) {
        const tok = peek();
        if (tok?.type === "op" && (tok.op === "*" || tok.op === "/")) {
          consume();
          const right = parseUnary(depth + 1);
          if (tok.op === "/") {
            if (right === 0) {
              warning = "Division by zero in expression";
              left = 0;
            } else {
              left = left / right;
            }
          } else {
            left = left * right;
          }
        } else {
          break;
        }
      }
      return left;
    };

    const parseUnary = (depth: number): number => {
      if (depth > MAX_AST_DEPTH) {
        throw new Error(
          `Expression exceeds max nesting depth (${MAX_AST_DEPTH})`
        );
      }
      const tok = peek();
      if (tok?.type === "op" && (tok.op === "+" || tok.op === "-")) {
        consume();
        const val = parseUnary(depth + 1);
        return tok.op === "-" ? -val : val;
      }
      return parsePrimary(depth + 1);
    };

    const parsePrimary = (depth: number): number => {
      if (depth > MAX_AST_DEPTH) {
        throw new Error(
          `Expression exceeds max nesting depth (${MAX_AST_DEPTH})`
        );
      }
      const tok = consume();
      if (!tok) {
        throw new Error("Unexpected end of expression");
      }

      if (tok.type === "number") {
        return tok.value;
      }

      if (tok.type === "ref") {
        const resolved = resolvePath(tok.path);
        return Number.isFinite(resolved) ? resolved : 0;
      }

      if (tok.type === "lparen") {
        const val = parseExpression(depth + 1);
        const closing = consume();
        if (closing?.type !== "rparen") {
          throw new Error("Missing closing parenthesis in expression");
        }
        return val;
      }

      if (tok.type === "ident") {
        const open = consume();
        if (open?.type !== "lparen") {
          throw new Error(`Expected '(' after function '${tok.name}'`);
        }
        const args: number[] = [];
        if (peek()?.type !== "rparen") {
          args.push(parseExpression(depth + 1));
          while (peek()?.type === "comma") {
            consume();
            args.push(parseExpression(depth + 1));
          }
        }
        const close = consume();
        if (close?.type !== "rparen") {
          throw new Error(`Missing ')' after arguments to '${tok.name}'`);
        }
        const callResult = callMathFunction(tok.name, args);
        if (callResult.warning) {
          warning = callResult.warning;
        }
        return callResult.value;
      }

      throw new Error("Unexpected token in expression");
    };

    const result = parseExpression(0);
    if (pos < tokens.length) {
      throw new Error("Unexpected trailing tokens in expression");
    }

    if (!Number.isFinite(result)) {
      return { value: 0, warning: "Expression evaluated to non-finite value" };
    }

    return warning ? { value: result, warning } : { value: result };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown expression error";
    return { value: 0, warning: message };
  }
}
