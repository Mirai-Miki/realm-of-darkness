/**
 * Declarative boolean predicate AST for conditional effect matching.
 *
 * Inspired by Pathfinder 2e Rule Elements predicates.
 *
 * @packageDocumentation
 */

import { z } from "zod";

/**
 * Operand used in numeric/equality predicate comparisons.
 * Strings starting with `@` are resolved as dynamic stat/context paths.
 */
export type PredicateOperand = string | number;

/**
 * Recursive boolean predicate evaluated against active tags and numeric context.
 */
export type EffectPredicate =
  | string
  | { and: EffectPredicate[] }
  | { or: EffectPredicate[] }
  | { not: EffectPredicate }
  | { nor: EffectPredicate[] }
  | { eq: [PredicateOperand, PredicateOperand] }
  | { gt: [PredicateOperand, PredicateOperand] }
  | { gte: [PredicateOperand, PredicateOperand] }
  | { lt: [PredicateOperand, PredicateOperand] }
  | { lte: [PredicateOperand, PredicateOperand] };

const PredicateOperandSchema = z.union([
  z.string().min(1).max(120),
  z.number().finite(),
]);

/**
 * Zod schema validating recursive effect predicate AST nodes.
 */
export const EffectPredicateSchema: z.ZodType<EffectPredicate> = z.lazy(() =>
  z.union([
    z.string().min(1).max(120),
    z.object({ and: z.array(EffectPredicateSchema).min(1).max(20) }),
    z.object({ or: z.array(EffectPredicateSchema).min(1).max(20) }),
    z.object({ not: EffectPredicateSchema }),
    z.object({ nor: z.array(EffectPredicateSchema).min(1).max(20) }),
    z.object({ eq: z.tuple([PredicateOperandSchema, PredicateOperandSchema]) }),
    z.object({ gt: z.tuple([PredicateOperandSchema, PredicateOperandSchema]) }),
    z.object({
      gte: z.tuple([PredicateOperandSchema, PredicateOperandSchema]),
    }),
    z.object({ lt: z.tuple([PredicateOperandSchema, PredicateOperandSchema]) }),
    z.object({
      lte: z.tuple([PredicateOperandSchema, PredicateOperandSchema]),
    }),
  ])
);
