/**
 * Recursive boolean predicate evaluator for conditional effect & roll matching.
 *
 * @packageDocumentation
 */

import type { EffectPredicate, PredicateOperand } from "@realm/common";

/**
 * Runtime evaluation context supplied to the predicate evaluator.
 */
export interface PredicateEvaluationContext {
  /** Set of active tags (character tags, granted tags, roll selectors/tags) */
  tags: ReadonlySet<string>;
  /** Callback resolving dynamic `@path` operands into numeric values */
  resolveValue: (path: string) => number;
}

/**
 * Resolves a comparison operand to either a numeric value (for `@path` refs or literals)
 * or a plain string literal.
 */
function resolveOperand(
  operand: PredicateOperand,
  context: PredicateEvaluationContext
): string | number {
  if (typeof operand === "number") {
    return operand;
  }
  if (operand.startsWith("@")) {
    return context.resolveValue(operand.slice(1));
  }
  return operand;
}

/**
 * Resolves a comparison operand strictly as a finite number for ordering comparisons.
 */
function resolveNumericOperand(
  operand: PredicateOperand,
  context: PredicateEvaluationContext
): number {
  const val = resolveOperand(operand, context);
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : 0;
  }
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Evaluates a single `EffectPredicate` node against the supplied context.
 *
 * @param predicate - Predicate string tag or combinator object
 * @param context - Active tags and dynamic numeric resolver
 * @returns True if the predicate passes
 */
export function evaluatePredicate(
  predicate: EffectPredicate,
  context: PredicateEvaluationContext
): boolean {
  if (typeof predicate === "string") {
    return context.tags.has(predicate);
  }

  if ("and" in predicate) {
    return predicate.and.every((sub) => evaluatePredicate(sub, context));
  }

  if ("or" in predicate) {
    return predicate.or.some((sub) => evaluatePredicate(sub, context));
  }

  if ("not" in predicate) {
    return !evaluatePredicate(predicate.not, context);
  }

  if ("nor" in predicate) {
    return !predicate.nor.some((sub) => evaluatePredicate(sub, context));
  }

  if ("eq" in predicate) {
    const [a, b] = predicate.eq;
    return resolveOperand(a, context) === resolveOperand(b, context);
  }

  if ("gt" in predicate) {
    const [a, b] = predicate.gt;
    return (
      resolveNumericOperand(a, context) > resolveNumericOperand(b, context)
    );
  }

  if ("gte" in predicate) {
    const [a, b] = predicate.gte;
    return (
      resolveNumericOperand(a, context) >= resolveNumericOperand(b, context)
    );
  }

  if ("lt" in predicate) {
    const [a, b] = predicate.lt;
    return (
      resolveNumericOperand(a, context) < resolveNumericOperand(b, context)
    );
  }

  if ("lte" in predicate) {
    const [a, b] = predicate.lte;
    return (
      resolveNumericOperand(a, context) <= resolveNumericOperand(b, context)
    );
  }

  return false;
}

/**
 * Evaluates an array of predicates using implicit top-level logical AND.
 * An empty array always passes.
 *
 * @param predicates - Predicate list from a modifier or trigger
 * @param context - Active tags and dynamic numeric resolver
 * @returns True if every predicate passes
 */
export function evaluatePredicates(
  predicates: readonly EffectPredicate[],
  context: PredicateEvaluationContext
): boolean {
  if (predicates.length === 0) {
    return true;
  }
  return predicates.every((predicate) => evaluatePredicate(predicate, context));
}
