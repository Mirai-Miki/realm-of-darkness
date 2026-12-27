# V5 Core + Companion + Players Guide — Level 2 Swarm Task Checklist

Concrete execution checklist accompanying [PLAN.md](./PLAN.md). Update checkboxes only after automated gates and Independent Verifier sign-off pass.

---

## Gate 0 — Prerequisites & Stage 0 Vertical-Slice Proof

- [ ] Phase 1 complete (`@realm/common` V5 & rule schemas frozen, positive + negative Jest tests green).
- [ ] Phase 2 complete (`@realm/content` strict YAML 1.2 + Zod `strictObject` + AST placeholder + graph + `audit:originality` green).
- [ ] Phase 3 complete (`apps/codex` decoupled Starlight rendering + website-only Dark Pack footer + Pagefind green).
- [ ] Stage 0 V5 Vertical-Slice Proof (12 `.mdx` files + negative failure fixtures) verified end-to-end.
- [ ] Read `Core Errata V5 2.0.pdf` in full via `oracle_read_pages` and run `oracle_check_errata(edition="5th", system="v5")`; record all findings in `PLAN.md` Section 2.
- [ ] Freeze remaining leaf slug lists (Banes, Powers, Rituals, Ceremonies, Formulae, Predator Types, Merits, Flaws, Backgrounds, Loresheets) from Oracle TOC/tables before spawning each wave.

---

## Pre-Frozen Core Slug Manifest

### Clans & Lineages (16 — `data/rules/5th/v5/clans/`)

| Slug                   | Classification | Notes                                                        |
| :--------------------- | :------------- | :----------------------------------------------------------- |
| `v5:clan:banu-haqim`   | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:brujah`       | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:gangrel`      | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:hecata`       | `clan`         | Players Guide                                                |
| `v5:clan:lasombra`     | `clan`         | Players Guide                                                |
| `v5:clan:malkavian`    | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:the-ministry` | `clan`         | Players Guide                                                |
| `v5:clan:nosferatu`    | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:ravnos`       | `clan`         | Companion / Players Guide                                    |
| `v5:clan:salubri`      | `clan`         | Companion / Players Guide                                    |
| `v5:clan:toreador`     | `clan`         | Core Book + Players Guide _(Stage 0)_                        |
| `v5:clan:tremere`      | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:tzimisce`     | `clan`         | Companion / Players Guide                                    |
| `v5:clan:ventrue`      | `clan`         | Core Book + Players Guide                                    |
| `v5:clan:caitiff`      | `caitiff`      | Core Book (0 in-clan disciplines, `xpMultiplierOverride: 6`) |
| `v5:clan:thin-blood`   | `thin_blood`   | Core Book (Alchemy + Thin-Blood Merits/Flaws)                |

### Disciplines (12 — `data/rules/5th/v5/disciplines/`)

`v5:discipline:animalism`, `v5:discipline:auspex`, `v5:discipline:blood-sorcery`, `v5:discipline:celerity` _(Stage 0)_, `v5:discipline:dominate`, `v5:discipline:fortitude`, `v5:discipline:obfuscate`, `v5:discipline:oblivion`, `v5:discipline:potence`, `v5:discipline:presence`, `v5:discipline:protean`, `v5:discipline:thin-blood-alchemy`.

### Compulsions (4 Universal + 14 Clan — `data/rules/5th/v5/compulsions/`)

- **Universal (4):** `v5:compulsion:hunger`, `v5:compulsion:dominance`, `v5:compulsion:harm`, `v5:compulsion:paranoia`.
- **Clan (14):** `v5:compulsion:judgment`, `v5:compulsion:rebellion`, `v5:compulsion:feral-impulses`, `v5:compulsion:morbidity`, `v5:compulsion:ruthlessness`, `v5:compulsion:delusion`, `v5:compulsion:transgression`, `v5:compulsion:cryptophilia`, `v5:compulsion:tempting-fate`, `v5:compulsion:affective-empathy`, `v5:compulsion:obsession` _(Stage 0)_, `v5:compulsion:perfectionism`, `v5:compulsion:covetousness`, `v5:compulsion:arrogance`.

### Pre-Wave Leaf Slug Freeze Checklist

- [ ] Freeze exact `banes/` slugs (primary + Players Guide alternate banes; fix old typos such as `fractured-persective` and `hated-and-hanted`, resolve `blood-addiction` vs `blood-lust`).
- [ ] Freeze exact `merits/`, `flaws/`, and `backgrounds/` slugs (including Thin-Blood merits/flaws and mutually exclusive groups).
- [ ] Freeze exact `powers/<discipline>/` slugs for all 12 Disciplines (Core + Companion + Players Guide).
- [ ] Freeze exact `rituals/`, `ceremonies/`, and `formulae/` slugs.
- [ ] Freeze exact `predator-types/` and `loresheets/` + `loresheet-tiers/<sheet>/tier-1..5` slugs.

---

## Wave 1 — Atomic Leaves (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory        | Scope                                                                         | Status |
| :------- | :------------------------------- | :---------------------------------------------------------------------------- | :----- |
| **W1-A** | `data/rules/5th/v5/banes/`       | All 14 primary Banes + Players Guide alternate Banes (incl. Stage 0 verified) | `[ ]`  |
| **W1-B** | `data/rules/5th/v5/compulsions/` | 4 Universal + 14 Clan Compulsions (incl. Stage 0 verified)                    | `[ ]`  |
| **W1-C** | `data/rules/5th/v5/disciplines/` | All 12 Discipline parent `.mdx` files (incl. `oblivion.mdx` & `protean.mdx`)  | `[ ]`  |
| **W1-D** | `data/rules/5th/v5/merits/`      | Core + Players Guide Merits & Thin-Blood Merits                               | `[ ]`  |
| **W1-E** | `data/rules/5th/v5/flaws/`       | Core + Players Guide Flaws & Thin-Blood Flaws                                 | `[ ]`  |
| **W1-F** | `data/rules/5th/v5/backgrounds/` | Core + Players Guide Backgrounds & Haven/Background Flaws                     | `[ ]`  |

### Wave 1 Gate

- [ ] `pnpm format && pnpm lint`
- [ ] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [ ] `pnpm --filter @realm/content audit:originality`
- [ ] Independent Verifier 1 audit complete (Oracle accuracy, errata, effects, zero Dark Pack tags in `.mdx`).

---

## Wave 2 — Scoped Leaves (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory                                               | Scope                                                                | Status |
| :------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------- | :----- |
| **W2-A** | `data/rules/5th/v5/powers/{animalism,auspex,celerity}/`                 | All Level 1–5 Powers for Animalism, Auspex, Celerity                 | `[ ]`  |
| **W2-B** | `data/rules/5th/v5/powers/{dominate,fortitude,obfuscate}/`              | All Level 1–5 Powers for Dominate, Fortitude, Obfuscate              | `[ ]`  |
| **W2-C** | `data/rules/5th/v5/powers/{potence,presence,protean}/`                  | All Level 1–5 Powers for Potence, Presence, Protean                  | `[ ]`  |
| **W2-D** | `data/rules/5th/v5/powers/{blood-sorcery,oblivion,thin-blood-alchemy}/` | All Level 1–5 Powers for Blood Sorcery, Oblivion, Thin-Blood Alchemy | `[ ]`  |
| **W2-E** | `data/rules/5th/v5/rituals/`                                            | All Blood Sorcery Rituals (Core + Players Guide)                     | `[ ]`  |
| **W2-F** | `data/rules/5th/v5/ceremonies/`                                         | All Oblivion Ceremonies (verify `prerequisitePower` cross-refs)      | `[ ]`  |
| **W2-G** | `data/rules/5th/v5/formulae/`                                           | All Thin-Blood Alchemy Formulae (incl. counterfeit links)            | `[ ]`  |
| **W2-H** | `data/rules/5th/v5/loresheet-tiers/`                                    | All atomic `tier-1..5.mdx` leaves for included Loresheets            | `[ ]`  |

### Wave 2 Gate

- [ ] `pnpm format && pnpm lint`
- [ ] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [ ] `pnpm --filter @realm/content audit:originality`
- [ ] Independent Verifier 2 audit complete (Rouse counts, Oblivion stains, Amalgams, dice pools, effects, originality).

---

## Wave 3 — Composite Parents & Core Rules (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory            | Scope                                                                                                            | Status |
| :------- | :----------------------------------- | :--------------------------------------------------------------------------------------------------------------- | :----- |
| **W3-A** | `data/rules/5th/v5/clans/`           | All 14 Clans + Caitiff + Thin-Blood referencing Wave 1 slugs                                                     | `[ ]`  |
| **W3-B** | `data/rules/5th/v5/predator-types/`  | All Core + Players Guide Predator Types (grantsAdvantages/Flaws)                                                 | `[ ]`  |
| **W3-C** | `data/rules/5th/v5/loresheets/`      | All Loresheet parent files referencing Wave 2 tier slugs                                                         | `[ ]`  |
| **W3-D** | `data/rules/5th/v5/{rules,effects}/` | Core V5 rules (Blood Potency, Hunger/Rouse, Frenzy, Resonance, Remorse) & standalone effects (`blood-surge.mdx`) | `[ ]`  |

### Wave 3 & Final V5 Pilot Gate

- [ ] `pnpm format && pnpm lint`
- [ ] `pnpm --filter @realm/common test`
- [ ] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [ ] `pnpm --filter @realm/content audit:originality`
- [ ] `pnpm --filter @realm/core test` (static effect dry-run resolves against fixture Vampire5th characters)
- [ ] `pnpm --filter @realm/codex build` (all V5 pages + Pagefind + website-only Dark Pack footer)
- [ ] Independent Verifier 3 sign-off recorded.
- [ ] Mark Phase 5 `[x]` in [MASTER_PLAN.md](../MASTER_PLAN.md).
