---
name: effect-system
description: Guides authoring official MDX frontmatter effects in packages/content/, integrating character sheet and dice roll modifiers across @realm/core, apps/discord, apps/api, and @realm/repositories, attaching bound or PvP feature effects (Merits, Flaws, Powers, Forms, Equipment), managing combat/narrative durations, and handling tracker overflow policies. Use this skill whenever creating, modifying, or consuming character effects or temporary sheet alterations anywhere in the repository.
---

# Effect System

This skill enforces the architecture and authoring conventions for Realm of Darkness's **Modular Character Effect System**. Before extending any enum, modifier, or schema, **read the actual source of truth** under `packages/common/src/effects/` rather than guessing field names.

## When to Use This Skill

- Authoring or editing `effects:` / `effect:` YAML frontmatter inside `.mdx` mechanic files in `packages/content/collections/mechanics/`.
- Attaching effects to features such as **Merits, Flaws, Discipline Powers, Gifts, Werewolf Forms, or Equipment** (including PvP targeting).
- Resolving effective character stats, tracker maximums, specialties, or roll modifiers in `@realm/core`, `apps/discord`, or `apps/api`.
- Adding or updating custom homebrew effect definitions in PostgreSQL (`@realm/repositories`).
- Wiring combat turn/round countdowns, narrative scope expiry, roll-use consumption, or tracker overflow handling.

---

## 1. Architectural Golden Rules

1. **Non-Destructive Layered Resolution**: Never mutate base sheet values (`health.total`, `willpower.total`, `attributes`, `skills`) for temporary buffs, forms, or debuffs. Persist unmodified base data plus `activeEffects[]`, and compute effective values through `EffectResolutionEngine.resolve(character, defsMap)`.
2. **Definition vs. Instance Separation**:
   - `EffectDefinitionData` is the immutable blueprint (stored in `@realm/content`, PostgreSQL `custom_effect_definitions`, or embedded inline).
   - `ActiveEffectInstanceData` is the lightweight runtime state attached to a character (`id`, `enabled`, `stacks`, `duration`, `origin`, `contextValues`, `overrides`).
3. **Strict Package Isolation**: Packages depend **only** on `@realm/common` (plus `@realm/repositories` → `@realm/database`). Never import `@realm/content` or `@realm/repositories` inside `@realm/core`. Applications (`apps/discord`, `apps/api`) compose concrete providers via `CompositeEffectDefinitionProvider` and inject `IEffectDefinitionProvider`.
4. **Roll Controller Autonomy**: Effect definitions declare only their **default** `applicationMode` (`auto` | `optional` | `manual`). The dice roller owns per-roll overrides (`excludedEffectIds` / `includedEffectIds` / `excludedModifierSlugs`) so even an `auto` modifier can be excluded for a specific roll without toggling the underlying sheet effect off.
5. **500-Line Budget & Strict Typing**: Keep effect helpers cohesive and modular, use zero `any`, and rely on Zod-inferred types from `@realm/common` (see `zod-validation` skill).

---

## 2. Decision Tree

### A. Where Should an Effect Definition Live?

- **Official tabletop mechanic (non-homebrew)** → YAML frontmatter (`effects:` array) inside its owning `.mdx` file under `packages/content/collections/mechanics/`, or a standalone `.mdx` under `collections/mechanics/<edition>/<game>/effects/`.
- **Reusable Chronicle or User homebrew template** → PostgreSQL `custom_effect_definitions` via `CustomEffectRepository` (`scope: "chronicle"` or `"user"`).
- **One-off ad-hoc Storyteller buff/debuff** → `inlineDefinition` directly on the character's `ActiveEffectInstanceData` (never needs a DB template).

### B. How Should a Feature Attach Its Effects?

- **`binding: "bound"`** → Passive/continuous effects owned by a **Merit, Flaw, Form, or Equipment**. Automatically applied via `attachFeatureEffects` when added, and automatically removed via `detachFeatureEffects(instances, sourceInstanceId)` when removed.
- **`binding: "on_activate"`** → Temporary effects applied when a **Power/Discipline/Gift** is activated via `activateFeatureEffects`. Supports `target: "self" | "other" | "both"` for PvP effects.
- **`binding: "on_trigger"`** → Conditional effects fired only when a `TriggerEventType` (such as `roll_success`, `roll_bestial_failure`, or `tracker_overflow`) passes its `minMargin` and `predicate`.

### C. Which Modifier Kind Should You Use?

- **`kind: "sheet"`** → Alters numeric stats, attributes, skills, tracker maximums (`tracker.health.max`), virtual `derived.*` stats, or `sheet.<dot.path>`.
- **`kind: "roll"`** → Alters dice `pool`, `difficulty`, `auto_successes`, `secondary_dice`, `explode_threshold`, or toggles a `RollRuleFlag` (`grant_specialty`, `rouse_reroll`, `rage_reroll`, `force_rote`, `ignore_wound_penalty`, `cancel_ones`, `no_cancel_ones`).
- **`kind: "grant"`** → Injects a predicate `tag` (e.g. `self:form:crinos`) or temporary skill `specialty` (e.g. `target: "skill.brawl"`, `value: "Grappling"`).
- **`kind: "suppress"`** → Disables other modifiers matching a tag or slug (e.g. `targetTagOrSlug: "system:wound-penalty"`).

### D. Which `stacking` Policy & `stackGroup` Should You Pick?

- **`stacking` (instance-level, matched by `stackKey ?? slug`)**:
  - `ignore_if_present`: Unique passives (Forms, Banes, Merits).
  - `refresh`: Temporary buffs that reset duration instead of doubling (Blood Surge, timed wards).
  - `increment_stacks`: Cumulative stacks up to `maxStacks` (additive modifiers multiply by `stacks`).
  - `stack`: Multiple independent instances allowed concurrently.
- **`stackGroup` (modifier-level)**: Named bonus/penalty group (e.g. `"circumstance"`, `"equipment"`). Within the same group, only the **highest positive** AND **lowest negative** modifier apply; untyped modifiers stack additively.

---

## 3. Authoring Effects in `.mdx` Frontmatter (`packages/content/`)

Documentation and executable effect definitions live together in YAML frontmatter (Option A — single source of truth).

### Naming Convention (Globally Unique Slugs)

Format: `<game-or-edition>:<category>:<kebab-name>`

- `v5:bane:aesthetic-fixation`
- `v5:effect:blood-surge`
- `w5:form:crinos`
- `wod20:system:wound-penalty`

Duplicate slugs anywhere under `collections/mechanics/` throw a `RealmError` in `loadAllStaticEffects()`.

### Critical YAML Pitfalls

1. **Always quote strings starting with `@` or `-@`**: In YAML, `@` is a reserved indicator. Unquoted `value: @derived.baneSeverity` fails parsing. Always write `value: "@derived.baneSeverity"` or `value: "-@derived.baneSeverity"`.
2. **Use exact lowercase `Splat` enum values** in `splats:`: `vampire5th`, `werewolf5th`, `hunter5th`, `human5th`, `ghoul5th`, `vampire20th`, `werewolf20th`, `mage20th`, `changeling20th`, `demon20th`, `wraith20th`, `human20th`, `ghoul20th`. Omit `splats` for universal effects.
3. **Never write `op: subtract`**: Use `op: add` with a negative value (e.g. `value: -2` or `value: "-@derived.baneSeverity"`).
4. **Always include `op: add` on `roll` modifiers** (explicitly matches `RollModifierDataSchema` TypeScript output requirements even when setting only `flag:`).
5. **Validate every `.mdx` change**: Run `pnpm --filter @realm/content test` immediately after editing or adding `.mdx` effect definitions.

See [./examples/mdx-effect-frontmatter.mdx](./examples/mdx-effect-frontmatter.mdx) for a parser-verified multi-effect template.

---

## 4. Canonical Reference Tables

### Target Paths (`CharacterPathAdapter`)

| Path Pattern | Resolution | Notes |
| :--- | :--- | :--- |
| `attribute.<key>` | Phase 1 | Works on 5th (`number`) and 20th (`{ rating }`) |
| `attribute.physical` / `social` / `mental` / `*` | Phase 1 | Wildcard fan-out to all attributes in category |
| `skill.<key>` | Phase 1 | Skill/Ability rating |
| `skill.physical` / `social` / `mental` / `*` | Phase 1 | Wildcard fan-out |
| `stat.<key>` | Phase 1 | `hunger`, `bloodPotency`, `generation`, `humanity`, `rage`, `harano`, `hauglosk`, `desperation`, `danger`, `arete`, `banality`, `nightmare`, `torment`, `angst`, `blood`, `vitae` |
| `tracker.<name>.max` | Phase 2 | `health`, `willpower`, `bloodPool`, `rage`, `gnosis`, `corpus`, `glamour`, `pathos`, `faith`, `chimericalHealth` |
| `derived.<key>` | Phase 2 | V5: `baneSeverity`, `bloodSurgeDice`, `mendAmount`, `impairmentPenalty`; WoD20: `woundPenalty`, `initiativeBase`; Universal: `healthUndamaged`, `willpowerUndamaged` |
| `sheet.<dot.path>` | Phase 1 | Safe traversal fallback (blocks `__proto__`, `constructor`, `prototype`) |

### Roll Selectors & Built-in Predicate Tags

- **Selectors** (matched against `RollContextData`): `all`, `roll:<rollKind>` (e.g. `roll:standard`, `roll:rouse`, `roll:frenzy`), `roller:<rollerType>` (`roller:v5`, `roller:w5`, `roller:h5`, `roller:wod20`, `roller:cod`), `trait:<name>`, `trait:attribute.<name>`, `trait:skill.<name>`, `category:physical` / `category:social` / `category:mental`, plus custom context tags (e.g. `action:discipline`).
- **Auto-populated tags**: `self:splat:<splat>`, `self:edition:5th` / `self:edition:20th`, `self:impaired`, `self:health:impaired`, `self:incapacitated`, `self:form:<form>`, `self:despair`, `target:<targetTag>`, plus any `grant` (`grantType: "tag"`) tags.

### Sandboxed Expression Grammar (`evaluateEffectExpression`)

- **Operators**: `+`, `-`, `*`, `/`, unary `+`/`-`, parentheses `(...)`.
- **Functions**: `floor(x)`, `ceil(x)`, `round(x)`, `abs(x)`, `min(a, b, ...)`, `max(a, b, ...)`, `clamp(val, lo, hi)`.
- **Dynamic refs**: `@attribute.*`, `@skill.*`, `@stat.*`, `@derived.*`, `@tracker.*.max`, `@trigger.margin`, `@trigger.successes`, `@effect.stacks`.
- **Safety**: Zero `eval`, max 200 chars, max nesting depth 16, division by zero returns `0` + diagnostic, circular references emit `cycle_detected` instead of hanging.

### Predicate AST (`EffectPredicate`)

- Tag string: `"self:form:crinos"`
- Combinators: `{ and: [...] }`, `{ or: [...] }`, `{ not: <pred> }`, `{ nor: [...] }`
- Comparisons: `{ eq: [a, b] }`, `{ gt: [a, b] }`, `{ gte: [a, b] }`, `{ lt: [a, b] }`, `{ lte: [a, b] }` (operands starting with `@` resolve dynamically).

### Duration Kinds & Lifecycle Methods

| `duration.kind` | Required Fields | Lifecycle Method (`EffectLifecycleService`) |
| :--- | :--- | :--- |
| `permanent` | — | Removed only explicitly or via `detachFeatureEffects` |
| `manual` | — | Toggled/removed manually by player/ST |
| `rounds` | `rounds`, `tickTiming` (`start_of_turn` \| `end_of_turn` \| `end_of_round`) | `tickCombatTurn` / `tickCombatRound` |
| `uses` | `uses`, `consumeOnSelectors` | `consumeRollUses` (driven by `EffectTriggerService`) |
| `narrative` | `scope` (`scene` \| `night` \| `session` \| `story`) | `endNarrativeScope` (cascades downward: `story` expires all) |
| `until` | `expiresAt` (ISO datetime) | Explicit expiry check against current timestamp |

### Tracker Overflow (`overflowPolicy`)

Tracker-modifying sheet effects declare `overflowPolicy`:
- `keep`: Retain recorded damage above base max (default safe option; UI shows overflow/impairment).
- `clamp`: Trim excess damage down to the new effective max.
- `convert_to_aggravated`: Convert overflowing superficial boxes into aggravated up to the new effective max.

Use `lifecycle.resolve5thTrackerOverflow(...)` to compute adjustments and feed any emitted `overflowEvent` into `triggerService.evaluateTrackerOverflow(...)` so overflows can trigger effects (`event: "tracker_overflow"`).

---

## 5. Integrating Effects in Application Code

Standard pipeline inside apps (`apps/discord`, `apps/api`):

1. **Resolve external definitions** once via injected `IEffectDefinitionProvider` (built from `CompositeEffectDefinitionProvider([new DatabaseEffectDefinitionProvider(), new StaticContentEffectProvider()])`).
2. **Resolve sheet** synchronously via `EffectResolutionEngine.resolve(character, definitionsMap)`.
3. **Evaluate roll** (if rolling) via `RollModifierService.evaluate(resolvedSheet, rollContext, { excludedEffectIds, includedEffectIds })`.
4. **Evaluate post-roll triggers & uses** via `EffectTriggerService.evaluatePostRoll(...)`, apply the returned `EffectMutationPlan` via `EffectLifecycleService`, and persist **only if** `activeEffects` changed.
5. **Handle feature lifecycle** with `attachFeatureEffects`, `detachFeatureEffects`, and `activateFeatureEffects`.

See [./examples/feature-and-roll-integration.example.ts](./examples/feature-and-roll-integration.example.ts) for complete typed usage.

---

## 6. Common Pitfalls & Pre-PR Checklist

- **Discord UI**: Keep `*.recipes.ts` completely free of Discord.js builders (see `discord-render-engine` skill) and respect Discord's 5-button ActionRow cap.
- **Missing custom refs**: Never throw if a custom DB definition was deleted after being attached—`EffectResolutionEngine` preserves `cachedName` and emits an `unresolved_reference` diagnostic.
- **Verification before finishing**:
  - [ ] Quotes around every YAML string starting with `@` or `-@`?
  - [ ] All slugs globally unique and lowercase `splats` enum values valid?
  - [ ] No direct destructive mutations to base tracker totals or traits?
  - [ ] Ran `pnpm --filter @realm/content test` (for `.mdx` edits) and relevant package tests?
  - [ ] Ran `pnpm format`, `pnpm lint`, and filtered build?
