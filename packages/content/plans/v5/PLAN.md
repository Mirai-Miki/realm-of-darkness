# V5 Core + Companion + Players Guide — Level 1 Sub-Plan

Follows [TEMPLATE_SUBPLAN.md](../TEMPLATE_SUBPLAN.md), [AGENTS.md](../../AGENTS.md), and [CONTENT_ARCHITECTURE.md](../../docs/CONTENT_ARCHITECTURE.md). Execution checklist lives in [TASKS.md](./TASKS.md).

---

## 1. Oracle Scope Lock

- **Edition:** `"5th"` (`.cache/oracle/db/5th.db`)
- **System:** `"v5"`
- **Included Books (exact filenames from `oracle_catalog`):**
  - Core: `Core Book.pdf` (431 pages, offset 2)
  - Errata: `Core Errata V5 2.0.pdf` (5 pages, offset 0)
  - Players Guides / Companions: `Companion.pdf` (65 pages, offset 0), `Players Guide.pdf` (250 pages, offset 2)
- **Explicitly Deferred Books (tracked in future `plans/v5-supplements/`):**
  - `Blood Sigils.pdf`, `Cults of the Blood Gods.pdf`, `Chicago by Night.pdf`, `The Chicago Folios.pdf`, `Children of the Blood.pdf`, `Forbidden Religions.pdf`, `Gehenna War.pdf`, `In Memoriam.pdf`, `Live from the Succubus Club.pdf`, `Sabbat The Black Hand.pdf`, `Second Inquisition.pdf`, `Tattered Facade.pdf`, `Anarch.pdf`, `Camarilla.pdf`, `Blood Stained Love.pdf`, and all story modules (`Fall of London.pdf`, `Let the Streets Run Red.pdf`, etc.).

---

## 2. Errata Pre-Audit Protocol

Before Wave 1 starts, the Coordinator runs `oracle_check_errata(edition="5th", system="v5")` and reads `Core Errata V5 2.0.pdf` in full to populate the authoritative revision table inside [TASKS.md](./TASKS.md). Key areas known to have updates across Errata 2.0 / Companion / Players Guide:

| Area                                | Books to Cross-Check                        | Notes to Verify in Oracle                                                                                              |
| :---------------------------------- | :------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------- |
| Core Errata 2.0 rules & powers      | `Core Book.pdf` vs `Core Errata V5 2.0.pdf` | Read all 5 errata pages verbatim before Wave 1; record exact printed page citations.                                   |
| Companion Clans & Errata            | `Companion.pdf` vs `Players Guide.pdf`      | Verify Ravnos, Salubri, Tzimisce banes, compulsions, and updated discipline texts.                                     |
| Alternate Banes & Discipline Powers | `Players Guide.pdf`                         | Confirm alternate bane names/mechanics and newly consolidated Discipline powers, Rituals, Ceremonies, and Formulae.    |
| Oblivion & Hecata / Lasombra        | `Players Guide.pdf`                         | Verify Oblivion Stain-on-Rouse-Failure rules (`stainOnRouseFailure: true`) and Ceremony `prerequisitePower` links.     |
| Thin-Bloods & Caitiff               | `Core Book.pdf` + `Players Guide.pdf`       | Verify `classification: "caitiff" \| "thin_blood"` rules, XP multiplier override, and Thin-Blood Merit/Flaw balancing. |

---

## 3. `@realm/common` Schema Freeze Checklist

Must be complete and green before Stage 0 authoring begins (Phase 1 of [MASTER_PLAN.md](../MASTER_PLAN.md)):

- [ ] Reuses `GameEdition`, `Splat`, `V5ResonanceType`, `V5TemperamentType`, `Compulsion`, `ClanCompulsion`, `EffectDefinitionDataSchema`, `EffectAttachmentDataSchema`.
- [ ] `packages/common/src/dice/dice-pool-spec.definitions.ts` (`DicePoolSpecDataSchema`).
- [ ] `packages/common/src/character/5th-edition/v5/`:
  - `v5-cost.definitions.ts`
  - `v5-clan.definitions.ts`
  - `v5-discipline.definitions.ts`
  - `v5-character-options.definitions.ts`
  - `index.ts` (re-exported via `v5.definitions.ts`)
- [ ] `packages/common/src/rules/` (`rule-primitives`, `rule-definition.union`, `rule-popover`, `rule-provider.interface`).
- [ ] Positive & negative strict-type Jest tests passing in `packages/common/test/rule-schemas.test.ts`.

---

## 4. Stage 0 — V5 Vertical-Slice Proof Test (12 Atomic `.mdx` Files)

Executed during **Phase 2 & Phase 3** to prove the **entire** end-to-end architecture (strict YAML 1.2, Zod `strictObject`, negative build-failure fixtures, `{frontmatter.*}` placeholders, cross-ref graph & cycle detection, originality audit, atomic popover JSON, Effect System resolution, and decoupled `apps/codex` inline/accordion rendering) before launching Waves 1–3.

| #    | Canonical Slug                                            | Target Path (`packages/content/data/rules/5th/v5/...`)          | Architectural Proof Target                                                               |
| :--- | :-------------------------------------------------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| 1    | `v5:clan:toreador`                                        | `clans/toreador.mdx`                                            | Parent referencing Disciplines, primary Bane, variant Bane, Compulsion                   |
| 2    | `v5:bane:aesthetic-fixation`                              | `banes/aesthetic-fixation.mdx`                                  | Atomic Bane + executable `bound` roll penalty using `"-@derived.baneSeverity"`           |
| 3    | `v5:bane:agonizing-empathy`                               | `banes/agonizing-empathy.mdx`                                   | Alternate Bane from `Players Guide.pdf`                                                  |
| 4    | `v5:compulsion:obsession`                                 | `compulsions/obsession.mdx`                                     | Atomic Clan Compulsion referenced by both Clan & Bane                                    |
| 5    | `v5:discipline:celerity`                                  | `disciplines/celerity.mdx`                                      | Atomic Discipline parent using reused `V5ResonanceType`                                  |
| 6    | `v5:power:celerity:fleetness`                             | `powers/celerity/fleetness.mdx`                                 | Parent-scoped Power leaf + `CostDisplay` + `on_activate` effect attachment               |
| 7    | `v5:loresheet:descendant-of-helena`                       | `loresheets/descendant-of-helena.mdx`                           | Uniform Loresheet parent referencing 5 atomic Tier slugs                                 |
| 8–12 | `v5:loresheet-tier:descendant-of-helena:tier-1`..`tier-5` | `loresheet-tiers/descendant-of-helena/tier-1.mdx`..`tier-5.mdx` | Uniform atomic Tier leaves (individual hover popovers + inlined on Codex Loresheet page) |

**Negative Proof Fixtures (Must Fail Build/Tests):**

- String where integer required (`level: "two"`).
- Negative Rouse Check count (`rouseChecks: -1`).
- Unknown/typoed frontmatter key (`rouseCheck: 1` or Starlight `sidebar:`).
- Unquoted `@` YAML value (`value: @derived.baneSeverity`).
- Disallowed `import` statement or `# H1` in `.mdx` body.
- Broken `{frontmatter.mechanics.doesNotExist}` placeholder.
- Cross-edition reference (`v5` clan referencing a `v20` slug) and circular reference cycle.

---

## 5. Wave-Based Swarm Topology (Waves 1–3)

```mermaid
flowchart LR
    Gate0["Gate 0: Stage 0 Proof + Errata Audit + Frozen Leaf Slugs"] --> W1
    subgraph W1["Wave 1: Parallel Atomic Leaves (Disjoint Folders)"]
        W1A["Worker A: banes/"]
        W1B["Worker B: compulsions/"]
        W1C["Worker C: disciplines/"]
        W1D["Worker D: merits/ + flaws/ + backgrounds/"]
    end
    W1 --> V1["Auto Gate + Independent Verifier 1"]
    V1 --> W2
    subgraph W2["Wave 2: Parallel Scoped Leaves (Disjoint Folders)"]
        W2A["Worker A: powers/ (animalism, auspex, celerity)"]
        W2B["Worker B: powers/ (dominate, fortitude, obfuscate)"]
        W2C["Worker C: powers/ (potence, presence, protean)"]
        W2D["Worker D: powers/ (blood-sorcery, oblivion, thin-blood-alchemy)"]
        W2E["Worker E: rituals/ + ceremonies/ + formulae/"]
        W2F["Worker F: loresheet-tiers/"]
    end
    W2 --> V2["Auto Gate + Independent Verifier 2"]
    V2 --> W3
    subgraph W3["Wave 3: Parallel Composite Parents & Core Rules"]
        W3A["Worker A: clans/ (14 Clans + Caitiff + Thin-Blood)"]
        W3B["Worker B: predator-types/"]
        W3C["Worker C: loresheets/"]
        W3D["Worker D: rules/ + effects/"]
    end
    W3 --> V3["Full Repo Gate + Codex Build + Independent Verifier 3"]
```

---

## 6. V5 Effect System Mapping Policy

| Entity Type                                  | Default Binding                       | Guidance                                                                                                                                                                                                        |
| :------------------------------------------- | :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Banes**                                    | `bound`                               | Attach modifiers where Bane applies numeric/roll penalties scaling with `@derived.baneSeverity`; use `applicationMode: "optional"` when Storyteller/situation-gated. Purely narrative banes keep `effects: []`. |
| **Compulsions**                              | `on_trigger` / `manual`               | Attach `-2` dice penalties to non-compulsion actions only when cleanly expressible without false positives.                                                                                                     |
| **Powers / Rituals / Ceremonies / Formulae** | `on_activate` (or `bound` if passive) | Attach modifiers for clear static bonuses, passive ratings, tracker changes, or flags (e.g., `ignore_wound_penalty`, `rouse_reroll`). Leave purely narrative powers with `effects: []`.                         |
| **Merits / Flaws / Backgrounds**             | `bound`                               | Attach stat, specialty, tracker, or roll modifiers where clear (e.g., `Looks` social pool bonus/penalty); narrative contacts/resources keep `effects: []`.                                                      |
| **Loresheet Tiers**                          | `bound` / `on_activate`               | Attach only clean mechanical bonuses/specialties; narrative favors/plot hooks keep `effects: []`.                                                                                                               |
| **Core System Effects**                      | `manual` / `permanent`                | Include `v5:effect:blood-surge` and similar core mechanics under `effects/`.                                                                                                                                    |

---

## 7. Exit Criteria

See Section 7 of [TEMPLATE_SUBPLAN.md](../TEMPLATE_SUBPLAN.md) and the Standard Verification Command Matrix in [MASTER_PLAN.md](../MASTER_PLAN.md). All checks must pass with zero warnings/errors and Independent Verifier sign-off for Waves 1, 2, and 3.
