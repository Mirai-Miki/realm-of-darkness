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

Authoritative revision table compiled from all 5 pages of `Core Errata V5 2.0.pdf`, `oracle_check_errata(edition="5th", system="v5")`, and cross-checks against `Companion.pdf` (pp. 61–63) and `Players Guide.pdf` (pp. 70–75). All Wave 1–3 authors **must** implement the updated rule listed below — never pre-errata 2018 text.

### 2.1 `Core Errata V5 2.0.pdf` (Complete Revision Table — pp. 1–5)

| Core Target Section          | Core p.     | Errata p. | Authoritative Revision Summary                                                                                                                                                                      |
| :--------------------------- | :---------- | :-------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Hunt                     | p. 44       | p. 1      | Moves the parenthetical noting Storyteller Difficulty 4 ahead of Lars's two-success failure sentence for clarity.                                                                                   |
| Endings and Beginnings       | p. 57       | p. 1      | Updates Camarilla exclusion wording from "13th generation or lower" to **"14th generation or lower"**.                                                                                              |
| Prince                       | p. 57       | p. 1      | Changes "either sex" wording to **"The term is gender neutral."**                                                                                                                                   |
| Blood Bond                   | p. 58       | p. 1      | Expands definition to include **"or a vampire and a mortal"** alongside two vampires.                                                                                                               |
| Nosferatu Bane               | p. 85       | p. 1      | Changes "Revolting Flaw" to **"Repulsive Flaw"**; changes disguise penalty wording to "as non-deformed"; clarifies seeing a Nosferatu normally does **not** breach the Masquerade.                  |
| Opposition                   | p. 119      | p. 1      | Fixes table cross-reference in first bullet from "table above" to **"table below"**.                                                                                                                |
| Set Your Attributes          | p. 144      | p. 1      | Fixes dot spread typo: **"three Attributes at three dots, and four Attributes at two dots"** (was four at 3 / three at 2).                                                                          |
| Choose a Loresheet           | p. 151      | p. 1      | Adds Storyteller-discretion permission to purchase dots in **additional Loresheets during gameplay**.                                                                                               |
| Farmer (Predator Type)       | p. 177      | p. 1      | Cross-printed line replacement in Errata 2.0 PDF (errata PDF swaps line onto `Farmer`/`Folkloric Bane`); verify Farmer retains Feeding Flaw `(··) Vegan` per Core Book p. 177 and PG p. 236.        |
| Feeding (Flaw cross-ref)     | p. 181      | p. 1      | Errata PDF prints `Flaw: (··) Vegan.` → `Flaw: (··) Farmer.` (likely a PDF paste typo referencing Predator Type name; canonical Feeding Flaw remains `Vegan` in Core p. 181 and PG p. 236).         |
| Folkloric Bane               | p. 182      | p. 1      | Errata PDF prints mis-pasted Mawla string (`"a coven of elder Mawali would be a four-dot Mawla group"`); actual Core p. 182 `Folkloric Bane` list (UV, silver, holy water) stands.                  |
| Mawla (example 1)            | p. 192      | p. 1      | Removes stray dot rating ("two-dot Bond Junkie" → **"Bond Junkie"** with Short Bond).                                                                                                               |
| Mawla (example 2)            | p. 192      | p. 2      | Group Mawla cost example corrected from "three-dot" to **"four-dot Mawla group"** (coven of elder Mawali = 3+1).                                                                                    |
| Status (Flaw name)           | p. 194      | p. 2      | Renames 1-dot Status Flaw `"Notorious"` to **`"Suspect"`**.                                                                                                                                         |
| Bite Attacks                 | p. 213      | p. 2      | Full rewrite: grapple or Str+Brawl called shot (−1 success); deals **exactly 2 Aggravated** regardless of margin/modifier; feeding does 1 Aggravated/turn & slakes 1 Hunger (or raises target's).   |
| Stakes                       | p. 221      | p. 2      | Adds: when time/disturbance are not a factor, **no roll is required** to stake an incapacitated or sleeping vampire (ST discretion).                                                                |
| Ghouls                       | p. 234      | p. 2      | Extends ghoul rules to **"mortal or animal"**; master **grants 1st dot from one Discipline the master knows** (not strictly highest-rated) plus one Level 1 power known by the master.              |
| Damaging/Destroying Touchst. | p. 240      | p. 3      | Changes "harming their Touchstone" to **"preserving their Touchstone"** in ST drama guidance.                                                                                                       |
| Humanity Table               | p. 241      | p. 3      | Second `"Humanity 7"` row from top should read **`"Humanity 5"`**.                                                                                                                                  |
| Effects of Diablerie         | p. 241      | pp. 2–3   | Aura duration triggers if diablerist's generation was **"higher"** (not lower) than prey's; grants **5 XP per success** on `Humanity + BP` roll **even if the diablerist fails the contest**.       |
| Losing the Last Drop         | p. 241      | p. 3      | Changes "All their Attributes and scores increase to 5" to **"All their Physical Attributes increase to 5"** during wassail.                                                                        |
| Using Powers                 | p. 244      | p. 3      | Blood Potency & Intense Temperament bonuses apply **only** to pools directly aided by or using Disciplines, and **stack only once** if multiple Disciplines enhance the same roll.                  |
| Sense the Beast              | p. 245      | p. 3      | Critical win reveals exact creature type, Hunger (or equivalent) level, **and Resonance**.                                                                                                          |
| Auspex (Level header)        | p. 249      | p. 3      | Inserts missing **`Level 3`** header before `Scry the Soul`.                                                                                                                                        |
| Prowess                      | p. 264      | p. 3      | Also adds **half Potence rating (round up) to Melee damage** in addition to full Potence on unarmed damage and Strength feats.                                                                      |
| Brutal Feed                  | p. 264      | p. 3      | Clarifies victim takes bite damage first, then automatic feeding actions up to Potence (**halved, round down, vs. vampires**); **armor protects against the bite itself**.                          |
| Fist of Caine                | p. 266      | p. 3      | Changes Duration from `One turn` to **`One scene`**.                                                                                                                                                |
| Lingering Kiss               | p. 267      | pp. 3–4   | Rewritten to affect mortals or vampires; **superseded by `Companion.pdf` p. 62** (see Table 2.2 below — Social Attribute bonus only, 1-night buff, presence-nights withdrawal).                     |
| Feral Weapons                | p. 270      | p. 4      | Natural weapon becomes light piercing Brawl (`+2` damage); Bite Attacks still deal **2 Aggravated flat** without called-shot penalty; Superficial damage is **not halved**.                         |
| Mist Form                    | p. 271      | p. 4      | Inserts missing **`Level 5`** header before `Mist Form`.                                                                                                                                            |
| Blood Sorcery / TBA Ghouls   | p. 272      | p. 4      | Clarifies ghouls of Blood Sorcerers or Thin-Bloods drinking Sanguine temperament gain temporary **powers only, never Rituals**.                                                                     |
| Profane Hieros Gamos         | p. 285      | pp. 4–5   | **Full rewrite & promoted from Level 1 to Level 3**; usable by mortals or vampires, `Stamina + Resolve` vs. `8 - distillation successes (+ Bane Severity if vampire)`; permanent until repeated.    |
| Thin-Blood Alchemy example   | p. 287      | p. 5      | Fixes `Awaken the Sleeper` arithmetic example from `(5 - 3 = 2)` to **`(5 - 2 = 3)`**.                                                                                                              |
| Cover Table                  | p. 302      | p. 5      | Removes final two rows (`Very Hard`, `Nearly Impossible`); table ends at **`Murder Hole`**.                                                                                                         |
| Predator Pool                | p. 302      | p. 5      | Changes `"Headhunter"` to **`"Blood Leech"`**.                                                                                                                                                      |
| Competence Assumption        | p. 352      | p. 5      | Restores missing clause: `"In a game about emotions and relationships, it makes sense..."`.                                                                                                         |
| Church and State             | pp. 361,363 | p. 5      | Changes `"BOPE"` to **`"BOES"`**.                                                                                                                                                                   |
| Mortals                      | p. 370      | p. 5      | Rephrases sentence on Secondary Attributes & role-specific pools for clarity.                                                                                                                       |
| Sacrifice the Children       | p. 382      | p. 5      | Changes diablerie pool bonus from `Resolve + Humanity + Blood Potency` to **`Humanity + Blood Potency`**.                                                                                           |
| Additional Material          | pp. 397–429 | p. 5      | Integrates 10 bonus Loresheets (`Tyler`, `Zelios`, `Vasantasena`, `High Clan`, `Low Clan`, `Ambrus Maropis`, `Carmelita Neillson`, `Fiorenza Savona`, `Karl Schrekt`, `Xaviar`) & Appendices I–III. |

> [!WARNING]
> **Errata 2.0 PDF Copy-Paste Artifacts (`p. 1`):** Three adjacent lines on p. 1 of `Core Errata V5 2.0.pdf` (`Farmer`, `Feeding`, `Folkloric Bane`) contain garbled cross-line text from the official PDF layout. Cross-verified against `Core Book.pdf` pp. 177, 181–182, 192 and `Players Guide.pdf` pp. 235–236: `Farmer` grants Feeding Flaw `(··) Vegan`, `Folkloric Bane` covers UV/silver/holy water, and the elder Mawali example belongs to `Mawla` (p. 192).

### 2.2 Post-Errata 2.0 Updates (`Companion.pdf` & `Players Guide.pdf`)

| Area                               | Superseded Citation              | Authoritative Citation                 | Change Summary                                                                                                                                                                                 |
| :--------------------------------- | :------------------------------- | :------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blood Surge Increase               | `Core Book.pdf` p. 216           | `Companion.pdf` pp. 61, 63             | Increases Blood Surge by `+1` at every BP: BP 0=`+1`, BP 1–2=`+2`, BP 3–4=`+3`, BP 5–6=`+4`, BP 7–8=`+5`, BP 9–10=`+6`.                                                                        |
| Bane Severity Increase             | `Core Book.pdf` p. 216           | `Companion.pdf` pp. 61, 63             | Increases Bane Severity by `+1` at every BP ≥1: BP 0=`0`, BP 1–2=`2`, BP 3–4=`3`, BP 5–6=`4`, BP 7–8=`5`, BP 9–10=`6` (Thin-Bloods ignore unless taking `Clan Curse`).                         |
| Compulsions from Messy Criticals   | `Core Book.pdf` pp. 207–208      | `Companion.pdf` p. 62                  | Compulsions may trigger from **Messy Criticals** in addition to Bestial Failures.                                                                                                              |
| Taking Half as a Player            | `Core Book.pdf` p. 120           | `Companion.pdf` p. 62                  | Encourages STs to let players **Take Half** (hidden Difficulty) to avoid Hunger volatility on routine tests.                                                                                   |
| Lingering Kiss Errata (final)      | `Core Errata V5 2.0` p. 4        | `Companion.pdf` p. 62                  | Supersedes Errata 2.0: bonus = `ceil(Presence / 2)` to **one Social Attribute** for **1 night**; withdrawal lasts `Presence` nights (WP ignores 1 scene); blocked if Blood Bound/Unbondable.   |
| `Obeah` → `Panacea` (Auspex 2)     | `Companion.pdf` p. 24            | `Players Guide.pdf` p. 70              | Renamed to **`Panacea`** (Amalgam: Fortitude 1); `Unburdening the Bestial Soul` (Auspex 5, PG p. 71) prerequisite updated accordingly.                                                         |
| `Valeren` re-leveled (Fortitude 3) | `Companion.pdf` p. 25            | `Players Guide.pdf` p. 75              | Promoted from **Level 2 → Level 3** (Amalgam: Auspex 1). Author at Level 3.                                                                                                                    |
| Oblivion Rouse Stain Rule          | —                                | `Players Guide.pdf` p. 85              | Rolling **`1` or `10`** on any Oblivion power Rouse Check inflicts **1 Stain** in addition to Hunger gained; BP re-roll lets user pick either die (`stainOnRouseFailure: true`).               |
| Thin-Blood Alchemy In-Clan Rate    | `Core Book.pdf` p. 184           | `Players Guide.pdf` p. 103             | Any Thin-Blood learns Thin-Blood Alchemy at **in-clan XP rate** even without taking the Thin-Blood Alchemist Merit at creation.                                                                |
| Caitiff XP & Status                | `Core Book.pdf` pp. 105–108, 194 | `Players Guide.pdf` pp. 124–127        | 0 in-clan Disciplines (`xpMultiplierOverride: 6`), starts with `Suspect (·)` Flaw, cannot buy positive Status at creation.                                                                     |
| Companion Clans & Coterie Merits   | `Companion.pdf` pp. 7–40         | `Players Guide.pdf` pp. 39–55, 179–191 | Consolidates Ravnos, Salubri, Tzimisce plus Hecata, Lasombra, Banu Haqim, Ministry; expands Clan Coterie Merits from 11 to all **16** (adds Ministry, Toreador, Salubri, Caitiff, Thin-Blood). |

> **Oracle `errata` checks executed:** `bane`, `compulsion`, `discipline`, `ritual`, `ceremony` (none), `formula` (none), `thin-blood`, `caitiff` (none) across `edition="5th"`, `system="v5"`.

---

## 3. `@realm/common` Schema Freeze Checklist

Complete and green (Phase 1 & Phase 5.1 of [MASTER_PLAN.md](../MASTER_PLAN.md)):

- [x] Reuses `GameEdition`, `Splat`, `V5ResonanceType`, `V5TemperamentType`, `Compulsion`, `ClanCompulsion`, `EffectDefinitionDataSchema`, `EffectAttachmentDataSchema`.
- [x] `packages/common/src/dice/dice-pool-spec.definitions.ts` (`DicePoolSpecDataSchema`).
- [x] `packages/common/src/character/5th-edition/wod5-core-traits.definitions.ts` (`5th:attribute`, `5th:skill` edition-shared schemas with structured `ratings[]`).
- [x] `packages/common/src/character/5th-edition/v5/`:
  - `v5-cost.definitions.ts`
  - `v5-clan.definitions.ts`
  - `v5-discipline.definitions.ts`
  - `v5-character-options.definitions.ts`
  - `index.ts` (re-exported via `v5.definitions.ts`)
- [x] `packages/common/src/rules/` (`rule-primitives`, `rule-definition.union`, `rule-popover`, `rule-provider.interface`).
- [x] Positive & negative strict-type Jest tests passing in `packages/common/test/rule-schemas.test.ts`.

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

| Entity Type                                  | Default Binding                       | Guidance                                                                                                                                                                                                                                                       |
| :------------------------------------------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Banes**                                    | `bound`                               | Attach modifiers where Bane applies numeric/roll penalties scaling with `@derived.baneSeverity`; use `applicationMode: "optional"` when Storyteller/situation-gated. Purely narrative banes keep `effects: []`.                                                |
| **Compulsions**                              | `on_trigger` / `manual`               | Attach `-2` dice penalties to non-compulsion actions only when cleanly expressible without false positives.                                                                                                                                                    |
| **Powers / Rituals / Ceremonies / Formulae** | `on_activate` (or `bound` if passive) | Attach modifiers for clear static bonuses, passive ratings, tracker changes, or flags (e.g., `ignore_wound_penalty`, `rouse_reroll`). Leave purely narrative powers with `effects: []`.                                                                        |
| **Merits / Flaws / Backgrounds**             | `bound`                               | Attach stat, specialty, tracker, or roll modifiers where clear (e.g., `Looks` social pool bonus/penalty); narrative contacts/resources keep `effects: []`.                                                                                                     |
| **Loresheet Tiers**                          | `bound` / `on_activate`               | Attach only clean mechanical bonuses/specialties; narrative favors/plot hooks keep `effects: []`.                                                                                                                                                              |
| **Core System Effects**                      | `manual` / `permanent`                | Embed `v5:effect:blood-surge`, `v5:effect:blush-of-life`, `v5:effect:frenzy-active`, and `v5:effect:intense-temperament` inside their owning `rules/*.mdx` frontmatter (`effects[]`). **NO** standalone `effects/` directory and **NO** `RuleKind.RuleEffect`. |

---

## 7. Refinement Standards (Phase 5.1 & 5.2 v2 Baseline)

All V5 entries and Codex pages adhere to the mandatory v2 standards established across Phase 5.1 (Waves A–C) and Phase 5.2 (see [AGENTS.md](../../AGENTS.md) and [CONTENT_ARCHITECTURE.md](../../docs/CONTENT_ARCHITECTURE.md)):

- **Zero URLs & 2-segment category slugs:** `@realm/content` contains zero URLs — canonical slugs only (`<RuleLink>` emits `[Label](rule:<slug>)`). Use 2-segment slugs (`5th:attributes`, `5th:skills`, `v5:clans`, `v5:disciplines`, `v5:predator-types`, `v5:advantages-and-flaws`, `v5:loresheets`, `v5:coterie`) for rule-bearing overviews without redundant `:rule:` segments.
- **No standalone `effects/` pages & no `RuleKind.RuleEffect`:** Executable effects live solely inside `effects[]` frontmatter on their owning mechanic/rule `.mdx` file (e.g., `v5:effect:blood-surge` & `v5:effect:blush-of-life` in `rules/gifts-of-the-blood.mdx`, `v5:effect:frenzy-active` in `rules/frenzy.mdx`, `v5:effect:intense-temperament` in `rules/resonance.mdx`).
- **Unified Bloodlines inside `v5:loresheets`:** Bloodlines are documented inside `v5:loresheets` (no separate Bloodlines page; `v5:background:bloodline` and `v5:background:loresheet` removed so `RuleKind.V5Background` holds strictly the **12 true Backgrounds**).
- **No frontmatter stat boxes, raw tag pills, or `Related Entries` footer grids:** Every reader-facing mechanical detail lives inside `.mdx` body prose via `{frontmatter.*}` and inline `<RuleLink slug="..." label="..." />`.
- **Smart `<RuleLink />` hyperlink contract:** `linkFormat: "rule-uri"` emits `[Label](rule:<slug>)` for link-aware consumers (Codex/Web resolve to canonical links); `linkFormat: "bold"` renders `**Label**` for plaintext/Discord. Link first mention when repeated closely; re-link after a long gap or in a later section/paragraph.
- **Edition-shared 5th Core Traits:** The 9 Attributes (`5th:attribute:*`) and 27 Skills (`5th:skill:*`) plus their index overviews (`5th:attributes`, `5th:skills`) live under `data/rules/5th/shared/` (routed at `/5th/shared/attributes/` and `/5th/shared/skills/`) with structured `ratings[]` for character-sheet popovers — never duplicated as `v5:*`.
- **Background Merits & Flaws placement:** Stored once atomically under `merits/` and `flaws/` (zero duplication), surfaced **both** grouped alongside their parent Background under `Backgrounds` **and** at the bottom of `Merits` / `Flaws` index pages.
- **Flattened Codex sidebar & purpose-built index UX:** Global `tableOfContents: false` and `pagination: false` (opt-in only). **No giant dropdowns** for large collections (`Clans`, `Attributes`, `Skills`, `Predator Types`, `Disciplines`, `Merits`, `Flaws`, `Backgrounds`, `Loresheets`, `Coterie` are single links). Card-button grids with SVG crest/icon placeholders (`<RuleCardGrid />`) for large parent entities (`Clans`, `Disciplines`, `Loresheets`); clean expandables (`<RuleAccordionList showPageLink={false} />`, no redundant summaries or noisy type chips) for concise entries (`Attributes`, `Skills`, `Predator Types`, `Merits`, `Flaws`, `Backgrounds`, `Coterie`, `Banes`, `Compulsions`, `Rituals`/`Ceremonies`/`Formulae`). **NO** `Effects` sidebar section or `/effects/` pages.

---

## 8. Exit Criteria

See Section 7 of [TEMPLATE_SUBPLAN.md](../TEMPLATE_SUBPLAN.md) and the Standard Verification Command Matrix in [MASTER_PLAN.md](../MASTER_PLAN.md). All checks must pass with zero warnings/errors and Independent Verifier sign-off for Waves 1, 2, 3, and Refinement Waves A–C.
