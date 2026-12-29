# V5 Core + Companion + Players Guide — Level 2 Swarm Task Checklist

Concrete execution checklist accompanying [PLAN.md](./PLAN.md). Update checkboxes only after automated gates and Independent Verifier sign-off pass.

---

## Gate 0 — Prerequisites & Stage 0 Vertical-Slice Proof

- [x] Phase 1 complete (`@realm/common` V5 & rule schemas frozen, positive + negative Jest tests green).
- [x] Phase 2 complete (`@realm/content` strict YAML 1.2 + Zod `strictObject` + AST placeholder + graph + `audit:originality` green).
- [x] Phase 3 complete (`apps/codex` decoupled Starlight rendering + website-only Dark Pack footer + Pagefind green).
- [x] Stage 0 V5 Vertical-Slice Proof (14 atomic Stage 0 V5 `.mdx` files + negative failure fixtures) verified end-to-end.
- [x] Read `Core Errata V5 2.0.pdf` (pp. 1–5) in full and run `oracle_check_errata(edition="5th", system="v5")`; record all findings in [PLAN.md](./PLAN.md) Section 2.
- [x] Freeze complete leaf slug manifest across **included books ONLY** (`Core Book.pdf`, `Core Errata V5 2.0.pdf`, `Companion.pdf`, `Players Guide.pdf`). Zero deferred supplements included.

---

## Frozen Leaf Slug Manifest (Strict Included-Book Scope)

> **Included Books Only:** `Core Book.pdf` (`CB`), `Core Errata V5 2.0.pdf` (`CE`), `Companion.pdf` (`CO`), `Players Guide.pdf` (`PG`). All page numbers are **printed book pages** (never raw PDF indices). Deferred supplements (`Blood Sigils`, `Cults of the Blood Gods`, `Chicago by Night`, `Anarch`, `Camarilla`, etc.) are strictly excluded.

### 1. Clans & Lineages (16 — `data/rules/5th/v5/clans/`)

| Slug                   | Classification | Source (Printed p.)                                                                |
| :--------------------- | :------------- | :--------------------------------------------------------------------------------- |
| `v5:clan:banu-haqim`   | `clan`         | PG pp. 15–20                                                                       |
| `v5:clan:brujah`       | `clan`         | CB pp. 65–68                                                                       |
| `v5:clan:gangrel`      | `clan`         | CB pp. 69–74                                                                       |
| `v5:clan:hecata`       | `clan`         | PG pp. 21–26                                                                       |
| `v5:clan:lasombra`     | `clan`         | PG pp. 27–32                                                                       |
| `v5:clan:malkavian`    | `clan`         | CB pp. 75–80                                                                       |
| `v5:clan:the-ministry` | `clan`         | PG pp. 33–38                                                                       |
| `v5:clan:nosferatu`    | `clan`         | CB pp. 81–86; CE p. 1                                                              |
| `v5:clan:ravnos`       | `clan`         | CO pp. 7–12; PG pp. 39–44                                                          |
| `v5:clan:salubri`      | `clan`         | CO pp. 13–16; PG pp. 45–50                                                         |
| `v5:clan:toreador`     | `clan`         | CB pp. 87–92 _(Stage 0)_                                                           |
| `v5:clan:tremere`      | `clan`         | CB pp. 93–98                                                                       |
| `v5:clan:tzimisce`     | `clan`         | CO pp. 17–23; PG pp. 51–55                                                         |
| `v5:clan:ventrue`      | `clan`         | CB pp. 99–104                                                                      |
| `v5:clan:caitiff`      | `caitiff`      | CB pp. 105–108; PG pp. 124–127 (0 in-clan disciplines, `xpMultiplierOverride: 6`)  |
| `v5:clan:thin-blood`   | `thin_blood`   | CB pp. 109–114; PG pp. 124, 128–136 (Thin-Blood Alchemy + Thin-Blood Merits/Flaws) |

### 2. Banes (28: 14 Primary + 14 Variant — `data/rules/5th/v5/banes/`)

> **Legacy Typo & Naming Resolution:**
>
> - `fractured-persective` (legacy typo) → **`v5:bane:fractured-perspective`** (Malkavian primary Bane, CB p. 79).
> - `hated-and-hanted` (legacy typo) → **`v5:bane:hunted`** (Salubri primary Bane, CO p. 15 / PG p. 47; book text reads _"The Salubri are hunted"_ — matches `packages/content/collections/mechanics/5th/v5/clans/README.md`).
> - `blood-addiction` vs `blood-lust` → **`v5:bane:blood-addiction`** (Banu Haqim primary Bane, PG p. 18; canonical slug already referenced in `collections/mechanics/5th/v5/clans/banu_haqim.md` and `README.md`; retire `blood-lust`).

#### Primary Banes (14)

| Slug                            | Clan         | Variant   | Source (Printed p.)  |
| :------------------------------ | :----------- | :-------- | :------------------- |
| `v5:bane:blood-addiction`       | Banu Haqim   | `primary` | PG p. 18             |
| `v5:bane:violent-temper`        | Brujah       | `primary` | CB p. 67             |
| `v5:bane:bestial-features`      | Gangrel      | `primary` | CB p. 73             |
| `v5:bane:painful-kiss`          | Hecata       | `primary` | PG p. 23             |
| `v5:bane:distorted-image`       | Lasombra     | `primary` | PG p. 29             |
| `v5:bane:fractured-perspective` | Malkavian    | `primary` | CB p. 79             |
| `v5:bane:abhors-the-light`      | The Ministry | `primary` | PG p. 36             |
| `v5:bane:repulsiveness`         | Nosferatu    | `primary` | CB p. 85; CE p. 1    |
| `v5:bane:doomed`                | Ravnos       | `primary` | CO p. 9; PG p. 42    |
| `v5:bane:hunted`                | Salubri      | `primary` | CO p. 15; PG p. 47   |
| `v5:bane:aesthetic-fixation`    | Toreador     | `primary` | CB p. 91 _(Stage 0)_ |
| `v5:bane:deficient-blood`       | Tremere      | `primary` | CB p. 97             |
| `v5:bane:grounded`              | Tzimisce     | `primary` | CO p. 18; PG p. 54   |
| `v5:bane:rarefied-tastes`       | Ventrue      | `primary` | CB p. 102            |

#### Alternate / Variant Banes (14 — `Players Guide.pdf` pp. 56–59)

| Slug                               | Clan         | Variant     | Source (Printed p.)  |
| :--------------------------------- | :----------- | :---------- | :------------------- |
| `v5:bane:noxious-blood`            | Banu Haqim   | `alternate` | PG p. 56             |
| `v5:bane:violence`                 | Brujah       | `alternate` | PG p. 56             |
| `v5:bane:survival-instincts`       | Gangrel      | `alternate` | PG p. 57             |
| `v5:bane:decay`                    | Hecata       | `alternate` | PG p. 57             |
| `v5:bane:callousness`              | Lasombra     | `alternate` | PG p. 57             |
| `v5:bane:unnatural-manifestations` | Malkavian    | `alternate` | PG p. 57             |
| `v5:bane:cold-blooded`             | The Ministry | `alternate` | PG p. 58             |
| `v5:bane:infestation`              | Nosferatu    | `alternate` | PG p. 58             |
| `v5:bane:unbirth-name`             | Ravnos       | `alternate` | PG p. 58             |
| `v5:bane:asceticism`               | Salubri      | `alternate` | PG p. 58             |
| `v5:bane:agonizing-empathy`        | Toreador     | `alternate` | PG p. 59 _(Stage 0)_ |
| `v5:bane:stolen-blood`             | Tremere      | `alternate` | PG p. 59             |
| `v5:bane:cursed-courtesy`          | Tzimisce     | `alternate` | PG p. 59             |
| `v5:bane:hierarchy`                | Ventrue      | `alternate` | PG p. 59             |

### 3. Compulsions (18: 4 Universal + 14 Clan — `data/rules/5th/v5/compulsions/`)

| Slug                              | Scope       | Clan / Roll  | Source (Printed p.)   |
| :-------------------------------- | :---------- | :----------- | :-------------------- |
| `v5:compulsion:hunger`            | `universal` | d10: 1–3     | CB p. 208; CO p. 62   |
| `v5:compulsion:dominance`         | `universal` | d10: 4–5     | CB p. 208; CO p. 62   |
| `v5:compulsion:harm`              | `universal` | d10: 6–7     | CB p. 209; CO p. 62   |
| `v5:compulsion:paranoia`          | `universal` | d10: 8–9     | CB p. 209; CO p. 62   |
| `v5:compulsion:judgment`          | `clan`      | Banu Haqim   | PG p. 18              |
| `v5:compulsion:rebellion`         | `clan`      | Brujah       | CB p. 210             |
| `v5:compulsion:feral-impulses`    | `clan`      | Gangrel      | CB p. 210             |
| `v5:compulsion:morbidity`         | `clan`      | Hecata       | PG p. 24              |
| `v5:compulsion:ruthlessness`      | `clan`      | Lasombra     | PG p. 30              |
| `v5:compulsion:delusion`          | `clan`      | Malkavian    | CB p. 210             |
| `v5:compulsion:transgression`     | `clan`      | The Ministry | PG p. 36              |
| `v5:compulsion:cryptophilia`      | `clan`      | Nosferatu    | CB p. 210             |
| `v5:compulsion:tempting-fate`     | `clan`      | Ravnos       | CO p. 9; PG p. 42     |
| `v5:compulsion:affective-empathy` | `clan`      | Salubri      | CO p. 15; PG p. 48    |
| `v5:compulsion:obsession`         | `clan`      | Toreador     | CB p. 210 _(Stage 0)_ |
| `v5:compulsion:perfectionism`     | `clan`      | Tremere      | CB p. 210             |
| `v5:compulsion:covetousness`      | `clan`      | Tzimisce     | CO p. 19; PG p. 54    |
| `v5:compulsion:arrogance`         | `clan`      | Ventrue      | CB p. 211             |

### 4. Disciplines (12 — `data/rules/5th/v5/disciplines/`)

| Slug                               | Category   | Resonance          | Source (Printed p.)       |
| :--------------------------------- | :--------- | :----------------- | :------------------------ |
| `v5:discipline:animalism`          | `mental`   | Animal             | CB pp. 244–245            |
| `v5:discipline:auspex`             | `mental`   | Phlegmatic         | CB pp. 248–249            |
| `v5:discipline:blood-sorcery`      | `sorcery`  | Sanguine           | CB pp. 271–272; CE p.4    |
| `v5:discipline:celerity`           | `physical` | Choleric           | CB p. 252 _(Stage 0)_     |
| `v5:discipline:dominate`           | `mental`   | Phlegmatic         | CB pp. 254–255            |
| `v5:discipline:fortitude`          | `physical` | Melancholic        | CB p. 258                 |
| `v5:discipline:obfuscate`          | `mental`   | Melancholic        | CB p. 260                 |
| `v5:discipline:oblivion`           | `mental`   | Empty / Psychopath | PG pp. 84–85              |
| `v5:discipline:potence`            | `physical` | Choleric           | CB pp. 263–264            |
| `v5:discipline:presence`           | `social`   | Sanguine           | CB p. 266                 |
| `v5:discipline:protean`            | `physical` | Animal             | CB p. 269                 |
| `v5:discipline:thin-blood-alchemy` | `alchemy`  | Variable           | CB pp. 282–284; PG p. 103 |

### 5. Backgrounds, Merits & Flaws (`data/rules/5th/v5/{backgrounds,merits,flaws}/`)

#### 5.1 Backgrounds (12 true Backgrounds — `data/rules/5th/v5/backgrounds/`)

> **Phase 5.2 Consolidation:** `v5:background:loresheet` and `v5:background:bloodline` were removed from `backgrounds/` and unified under the 2-segment overview **`v5:loresheets`** (`data/rules/5th/v5/loresheets.mdx`), so `RuleKind.V5Background` holds strictly the **12 true Backgrounds**.

| Slug                       | Dots         | Source (Printed p.)                   |
| :------------------------- | :----------- | :------------------------------------ |
| `v5:background:allies`     | 1–5 (PG 1–6) | CB pp. 184–185; PG p. 109             |
| `v5:background:contacts`   | 1–3          | CB p. 186; PG p. 110                  |
| `v5:background:fame`       | 1–5          | CB pp. 186–187; PG p. 110             |
| `v5:background:haven`      | 1–3+         | CB pp. 188–189; PG p. 111             |
| `v5:background:herd`       | 1–5          | CB pp. 189–190; PG p. 113             |
| `v5:background:influence`  | 1–5          | CB pp. 187–188; PG pp. 113–114        |
| `v5:background:mask`       | 1–2          | CB p. 190; PG p. 114                  |
| `v5:background:mawla`      | 1–5          | CB pp. 192–193; CE pp. 1–2; PG p. 115 |
| `v5:background:minor-boon` | 1–3          | CB pp. 193, 315; PG p. 116            |
| `v5:background:resources`  | 1–5          | CB p. 193; PG p. 116                  |
| `v5:background:retainers`  | 1–3          | CB p. 194; PG pp. 116–117             |
| `v5:background:status`     | 1–5          | CB p. 194; PG p. 117                  |

#### 5.2 Merits (78 built, 1 skipped — `data/rules/5th/v5/merits/`)

**General, Bonding, Feeding, Looks, Mask, Mythic & Other (23):**
`v5:merit:beautiful` (CB p. 179), `v5:merit:bloodhound` (CB p. 182), `v5:merit:bond-resistance` (CB p. 181), `v5:merit:check-the-trunk` (PG p. 119), `v5:merit:city-secrets` (PG p. 118), `v5:merit:cobbler` (CB p. 192; PG p. 115), `v5:merit:eat-food` (CB p. 182), `v5:merit:famous-face` (PG p. 118), `v5:merit:high-functioning-addict` (CB p. 180), `v5:merit:ingenue` (PG p. 118), `v5:merit:iron-gullet` (CB p. 182), `v5:merit:linguistics` (CB p. 179), `v5:merit:luck-of-the-devil` (PG p. 119), `v5:merit:nuit-mode` (PG p. 119), `v5:merit:remarkable-feature` (PG p. 118), `v5:merit:short-bond` (CB p. 181), `v5:merit:side-hustler` (PG pp. 119–120), `v5:merit:stunning` (CB p. 179), `v5:merit:tempered-will` (PG p. 120), `v5:merit:unbondable` (CB p. 181), `v5:merit:untouchable` (PG p. 120), `v5:merit:vessel-recognition` (PG pp. 118–119), `v5:merit:zeroed` (CB p. 192; PG p. 115). _(Count check: 23)_

**Haven Merits (14):**
`v5:merit:business-establishment` (PG p. 112), `v5:merit:cell` (CB p. 189), `v5:merit:furcus` (PG p. 112), `v5:merit:hidden-armory` (CB p. 189), `v5:merit:laboratory` (CB p. 189), `v5:merit:library` (CB p. 189), `v5:merit:location` (CB p. 189), `v5:merit:luxury` (CB p. 189), `v5:merit:machine-shop` (PG p. 113), `v5:merit:postern` (CB p. 189), `v5:merit:security-system` (CB p. 189), `v5:merit:surgery` (CB p. 189), `v5:merit:warding` (CB p. 189), `v5:merit:watchmen` (CB p. 189).

**Caitiff Merits (5 built, 1 skipped — PG pp. 126–127):**
~~`v5:merit:death-proof`~~ _(SKIPPED — 1-line stub on PG p. 234 with no rules prose across the 4 included books)_, `v5:merit:favored-blood` (PG p. 126), `v5:merit:mark-of-caine` (PG p. 126), `v5:merit:mockingbird` (PG p. 126), `v5:merit:sun-scarred` (PG p. 126), `v5:merit:uncle-fangs` (PG p. 127).

**Ghoul Merits (2 — CO p. 60; PG p. 141, 234):**
`v5:merit:blood-empathy` (PG p. 234), `v5:merit:unseemly-aura` (CO p. 60; PG p. 234).

**Thin-Blood Merits (14 — CB pp. 183–184; PG pp. 135–136):**
`v5:merit:abhorrent-blood` (PG p. 135), `v5:merit:anarch-comrades` (CB p. 183), `v5:merit:camarilla-contact` (CB p. 183), `v5:merit:catenating-blood` (CB p. 183), `v5:merit:day-drinker` (CB pp. 183–184), `v5:merit:discipline-affinity` (CB p. 184), `v5:merit:faith-proof` (PG p. 136), `v5:merit:lifelike` (CB p. 184), `v5:merit:low-appetite` (PG p. 136), `v5:merit:lucid-dreamer` (PG p. 136), `v5:merit:mortalitys-mien` (PG p. 136), `v5:merit:swift-feeder` (PG p. 136), `v5:merit:thin-blood-alchemist` (CB p. 184), `v5:merit:vampiric-resilience` (CB p. 184).

**Coterie & Clan Coterie Merits (20 — CO pp. 31–40; PG pp. 171–172, 179–191, 238):**

- Shared Coterie (4): `v5:merit:bolt-holes` (PG p. 171), `v5:merit:on-tap` (PG p. 171), `v5:merit:privileged` (PG p. 171), `v5:merit:transportation` (PG p. 172).
- Clan Coterie (16): `v5:merit:call-to-purpose` (Banu Haqim; CO p. 31; PG p. 179), `v5:merit:boot-and-rally` (Brujah; CO p. 32; PG p. 180), `v5:merit:pack-tactics` (Gangrel; CO p. 32; PG p. 181), `v5:merit:ars-moriendi` (Hecata; CO p. 33; PG p. 182), `v5:merit:at-any-cost` (Lasombra; CO p. 34; PG p. 182), `v5:merit:everything-is-connected` (Malkavian; CO p. 35; PG p. 183), `v5:merit:discerning` (The Ministry; PG p. 184), `v5:merit:contextual-contact` (Nosferatu; CO p. 37; PG p. 185), `v5:merit:cryptolect` (Ravnos; CO p. 38; PG p. 185), `v5:merit:restraint` (Salubri; PG p. 186), `v5:merit:all-access` (Toreador; PG p. 187), `v5:merit:multi-level-lorekeeping` (Tremere; CO p. 39; PG p. 188), `v5:merit:old-world-hospitality` (Tzimisce; CO p. 40; PG p. 189), `v5:merit:kindred-legacies` (Ventrue; CO p. 40; PG p. 189), `v5:merit:versatile-vitae` (Caitiff; PG p. 190), `v5:merit:mortal-heart` (Thin-Blood; PG p. 191).

_(Total Merits: 23 + 14 + 5 + 2 + 14 + 20 = **78** built; `v5:merit:death-proof` skipped)_

#### 5.3 Flaws (77 — `data/rules/5th/v5/flaws/`)

**General, Archaic, Bonding, Feeding, Looks, Mask, Mythic & Other (41):**
`v5:flaw:addiction` (CB p. 180), `v5:flaw:adversary` (CB p. 193), `v5:flaw:archaic` (CB p. 180), `v5:flaw:bond-junkie` (CB p. 181), `v5:flaw:bondslave` (CB p. 180), `v5:flaw:dark-secret` (CB p. 187), `v5:flaw:despised` (CB p. 187; PG p. 114), `v5:flaw:destitute` (CB p. 193), `v5:flaw:disliked` (CB pp. 187–188; PG p. 114), `v5:flaw:enemies` (CB pp. 184–185; PG p. 110), `v5:flaw:folkloric-bane` (CB p. 182), `v5:flaw:folkloric-block` (CB p. 182), `v5:flaw:hopeless-addiction` (CB p. 179), `v5:flaw:illiterate` (CB p. 179), `v5:flaw:infamy` (CB p. 187; PG p. 110), `v5:flaw:knowledge-hungry` (PG p. 121), `v5:flaw:known-blankbody` (CB p. 190; PG p. 115), `v5:flaw:known-corpse` (CB p. 190; PG p. 115), `v5:flaw:living-in-the-past` (CB p. 180), `v5:flaw:long-bond` (CB p. 181), `v5:flaw:methuselahs-thirst` (CB p. 181), `v5:flaw:no-haven` (CB p. 188), `v5:flaw:obvious-predator` (CB pp. 189–190), `v5:flaw:organovore` (CB p. 181), `v5:flaw:prestation-debts` (PG p. 121), `v5:flaw:prey-exclusion` (CB pp. 181–182), `v5:flaw:repulsive` (CB p. 179; CE p. 1), `v5:flaw:risk-taker` (PG p. 121), `v5:flaw:shunned` (CB p. 194), `v5:flaw:stake-bait` (CB p. 182), `v5:flaw:stalkers` (CB p. 194; PG p. 117), `v5:flaw:starving-decay` (PG p. 120), `v5:flaw:stench` (PG p. 120), `v5:flaw:stigmata` (CB p. 182), `v5:flaw:suspect` (CB p. 194; CE p. 2 — renamed from `Notorious`), `v5:flaw:transparent` (PG p. 120), `v5:flaw:twice-cursed` (PG p. 121), `v5:flaw:ugly` (CB p. 179), `v5:flaw:vegan` (CB p. 181; PG p. 236), `v5:flaw:vein-tapper` (PG p. 120), `v5:flaw:weak-willed` (CO p. 60; PG p. 121).

**Haven Flaws (4):**
`v5:flaw:compromised` (CB p. 188), `v5:flaw:creepy` (CB p. 188), `v5:flaw:haunted` (CB pp. 188–189), `v5:flaw:shared` (PG p. 113).

**Caitiff Flaws (7 — PG p. 127):**
`v5:flaw:befouling-vitae` (PG p. 127), `v5:flaw:clan-curse-caitiff` (PG p. 127 — disambiguated from Thin-Blood `Clan Curse`), `v5:flaw:debt-peon` (PG p. 127), `v5:flaw:liquidator` (PG p. 127), `v5:flaw:muddled-blood` (PG p. 127), `v5:flaw:walking-omen` (PG p. 127), `v5:flaw:word-scarred` (PG p. 237; listed in PG Master List p. 237, omitted in p. 127 prose).

**Ghoul Flaws (3 — PG p. 237):**
`v5:flaw:baneful-blood` (PG p. 237), `v5:flaw:crones-curse` (PG p. 237), `v5:flaw:distressing-fangs` (PG p. 237).

**Thin-Blood Flaws (16 — CB pp. 182–183; PG p. 135):**
`v5:flaw:baby-teeth` (CB p. 182), `v5:flaw:bestial-temper` (CB p. 182 — omitted from PG Master List, present in Core Book), `v5:flaw:branded-by-the-camarilla` (CB pp. 182–183), `v5:flaw:clan-curse-thin-blood` (CB p. 183 — disambiguated from Caitiff `Clan Curse`), `v5:flaw:dead-flesh` (CB p. 183), `v5:flaw:heliophobia` (PG p. 135), `v5:flaw:mortal-frailty` (CB p. 183), `v5:flaw:night-terrors` (PG p. 135), `v5:flaw:plague-bearer` (PG p. 135), `v5:flaw:shunned-by-the-anarchs` (CB p. 183), `v5:flaw:sloppy-drinker` (PG p. 135), `v5:flaw:sun-faded` (PG p. 135), `v5:flaw:supernatural-tell` (PG p. 135), `v5:flaw:twilight-presence` (PG p. 135), `v5:flaw:unending-hunger` (PG p. 135), `v5:flaw:vitae-dependency` (CB p. 183).

**Coterie Flaws (6 — PG pp. 172–173):**
`v5:flaw:bullies` (PG p. 172), `v5:flaw:cursed` (PG p. 172), `v5:flaw:custodians` (PG pp. 172–173), `v5:flaw:targeted` (PG p. 173), `v5:flaw:territorial` (PG p. 173), `v5:flaw:under-siege` (PG p. 173).

_(Total Flaws: 41 + 4 + 7 + 3 + 16 + 6 = **77**)_

> **Verified outcome (Wave 1):** `v5:merit:death-proof` was **skipped** (1-line stub on PG p. 234 with no rules prose across the 4 included books). `v5:merit:blood-empathy` (CO p. 59; PG p. 141), `v5:flaw:word-scarred` (PG p. 128), and Ghoul Flaws (`baneful-blood`, `crones-curse`, `distressing-fangs`; CO pp. 59–60; PG pp. 141–142) were verified and **authored**.

### 6. Discipline Powers (145 — `data/rules/5th/v5/powers/<discipline>/`)

> Note: `Thin-Blood Alchemy` has **no** separate base Discipline powers — its learnable entries are **Formulae** (Section 9). `Obeah` (CO p. 24) is consolidated under **`panacea`** (PG p. 70). `Valeren` (CO p. 25, L2) is promoted to **Level 3** (PG p. 75).

#### Animalism (14)

| Slug                                         | Lvl | Amalgam     | Prerequisite                       | Source (Printed p.) |
| :------------------------------------------- | :-: | :---------- | :--------------------------------- | :------------------ |
| `v5:power:animalism:bond-famulus`            |  1  | —           | —                                  | CB p. 245           |
| `v5:power:animalism:sense-the-beast`         |  1  | —           | —                                  | CB p. 245; CE p. 3  |
| `v5:power:animalism:animal-messenger`        |  2  | Auspex 1    | —                                  | PG p. 69            |
| `v5:power:animalism:feral-whispers`          |  2  | —           | —                                  | CB p. 245           |
| `v5:power:animalism:animal-succulence`       |  3  | —           | —                                  | CB p. 246           |
| `v5:power:animalism:messengers-command`      |  3  | Dominate 1  | Animal Messenger, Compel/Mesmerize | PG p. 69            |
| `v5:power:animalism:plague-of-beasts`        |  3  | —           | —                                  | PG p. 69            |
| `v5:power:animalism:quell-the-beast`         |  3  | —           | —                                  | CB p. 246           |
| `v5:power:animalism:unliving-hive`           |  3  | Obfuscate 2 | —                                  | CB p. 246           |
| `v5:power:animalism:subsume-the-spirit`      |  4  | —           | —                                  | CB p. 247           |
| `v5:power:animalism:sway-the-flock`          |  4  | —           | —                                  | PG p. 69            |
| `v5:power:animalism:animal-dominion`         |  5  | —           | —                                  | CB p. 247           |
| `v5:power:animalism:coax-the-bestial-temper` |  5  | —           | —                                  | PG p. 70            |
| `v5:power:animalism:drawing-out-the-beast`   |  5  | —           | —                                  | CB p. 247           |

_(Animalism: **14**)_

#### Auspex (13)

| Slug                                           | Lvl | Amalgam     | Prerequisite | Source (Printed p.)         |
| :--------------------------------------------- | :-: | :---------- | :----------- | :-------------------------- |
| `v5:power:auspex:heightened-senses`            |  1  | —           | —            | CB p. 249                   |
| `v5:power:auspex:sense-the-unseen`             |  1  | —           | —            | CB p. 249                   |
| `v5:power:auspex:panacea`                      |  2  | Fortitude 1 | —            | PG p. 70 (CO p. 24 `Obeah`) |
| `v5:power:auspex:premonition`                  |  2  | —           | —            | CB p. 249                   |
| `v5:power:auspex:reveal-temperament`           |  2  | —           | —            | PG p. 70                    |
| `v5:power:auspex:fatal-flaw`                   |  3  | Oblivion 1  | —            | PG p. 71                    |
| `v5:power:auspex:scry-the-soul`                |  3  | —           | —            | CB p. 250; CE p. 3          |
| `v5:power:auspex:share-the-senses`             |  3  | —           | —            | CB p. 250                   |
| `v5:power:auspex:spirits-touch`                |  4  | —           | —            | CB p. 250                   |
| `v5:power:auspex:clairvoyance`                 |  5  | —           | —            | CB p. 251                   |
| `v5:power:auspex:possession`                   |  5  | Dominate 3  | —            | CB p. 251                   |
| `v5:power:auspex:telepathy`                    |  5  | —           | —            | CB p. 252                   |
| `v5:power:auspex:unburdening-the-bestial-soul` |  5  | Dominate 3  | Panacea      | CO p. 24; PG pp. 71–72      |

#### Blood Sorcery (10)

| Slug                                       | Lvl | Amalgam | Prerequisite | Source (Printed p.) |
| :----------------------------------------- | :-: | :------ | :----------- | :------------------ |
| `v5:power:blood-sorcery:a-taste-for-blood` |  1  | —       | —            | CB pp. 272–273      |
| `v5:power:blood-sorcery:corrosive-vitae`   |  1  | —       | —            | CB p. 272           |
| `v5:power:blood-sorcery:extinguish-vitae`  |  2  | —       | —            | CB p. 273           |
| `v5:power:blood-sorcery:scour-secrets`     |  2  | —       | —            | PG p. 98            |
| `v5:power:blood-sorcery:blood-of-potency`  |  3  | —       | —            | CB p. 273           |
| `v5:power:blood-sorcery:scorpions-touch`   |  3  | —       | —            | CB pp. 273–274      |
| `v5:power:blood-sorcery:blood-aegis`       |  4  | —       | —            | PG pp. 98–99        |
| `v5:power:blood-sorcery:theft-of-vitae`    |  4  | —       | —            | CB p. 274           |
| `v5:power:blood-sorcery:baals-caress`      |  5  | —       | —            | CB p. 274           |
| `v5:power:blood-sorcery:cauldron-of-blood` |  5  | —       | —            | CB p. 274           |

_(Blood Sorcery: **10**)_

#### Celerity (13)

| Slug                                    | Lvl | Amalgam     | Prerequisite   | Source (Printed p.)   |
| :-------------------------------------- | :-: | :---------- | :------------- | :-------------------- |
| `v5:power:celerity:cats-grace`          |  1  | —           | —              | CB p. 252             |
| `v5:power:celerity:rapid-reflexes`      |  1  | —           | —              | CB p. 253             |
| `v5:power:celerity:fleetness`           |  2  | —           | —              | CB p. 253 _(Stage 0)_ |
| `v5:power:celerity:rush-job`            |  2  | —           | —              | PG p. 72              |
| `v5:power:celerity:blink`               |  3  | —           | —              | CB p. 253             |
| `v5:power:celerity:traversal`           |  3  | —           | —              | CB p. 253             |
| `v5:power:celerity:weaving`             |  3  | —           | Rapid Reflexes | PG p. 72              |
| `v5:power:celerity:blurred-momentum`    |  4  | —           | —              | PG p. 72              |
| `v5:power:celerity:draught-of-elegance` |  4  | —           | —              | CB p. 254             |
| `v5:power:celerity:unerring-aim`        |  4  | Auspex 2    | —              | CB p. 254             |
| `v5:power:celerity:unseen-strike`       |  4  | Obfuscate 4 | Blink          | PG p. 73              |
| `v5:power:celerity:lightning-strike`    |  5  | —           | —              | CB p. 254             |
| `v5:power:celerity:split-second`        |  5  | —           | —              | CB p. 254             |

#### Dominate (13)

| Slug                                    | Lvl | Amalgam         | Prerequisite | Source (Printed p.) |
| :-------------------------------------- | :-: | :-------------- | :----------- | :------------------ |
| `v5:power:dominate:cloud-memory`        |  1  | —               | —            | CB p. 256           |
| `v5:power:dominate:compel`              |  1  | —               | —            | CB p. 256           |
| `v5:power:dominate:slavish-devotion`    |  1  | Fortitude 1     | —            | PG p. 73            |
| `v5:power:dominate:dementation`         |  2  | Obfuscate 2     | —            | CB pp. 256–257      |
| `v5:power:dominate:domitors-favor`      |  2  | —               | —            | CO p. 25; PG p. 74  |
| `v5:power:dominate:mesmerize`           |  2  | —               | —            | CB p. 256           |
| `v5:power:dominate:submerged-directive` |  3  | —               | —            | CB p. 257           |
| `v5:power:dominate:the-forgetful-mind`  |  3  | —               | —            | CB p. 257           |
| `v5:power:dominate:ancestral-dominion`  |  4  | Blood Sorcery 2 | Mesmerize    | PG p. 74            |
| `v5:power:dominate:implant-suggestion`  |  4  | Presence 1      | —            | PG p. 74            |
| `v5:power:dominate:rationalize`         |  4  | —               | —            | CB p. 257           |
| `v5:power:dominate:mass-manipulation`   |  5  | —               | —            | CB p. 257           |
| `v5:power:dominate:terminal-decree`     |  5  | —               | —            | CB p. 257           |

#### Fortitude (13)

| Slug                                          | Lvl | Amalgam     | Prerequisite | Source (Printed p.)       |
| :-------------------------------------------- | :-: | :---------- | :----------- | :------------------------ |
| `v5:power:fortitude:resilience`               |  1  | —           | —            | CB p. 258                 |
| `v5:power:fortitude:unswayable-mind`          |  1  | —           | —            | CB p. 258                 |
| `v5:power:fortitude:earths-perseverance`      |  2  | —           | —            | PG pp. 74–75              |
| `v5:power:fortitude:enduring-beasts`          |  2  | Animalism 1 | —            | CB pp. 258–259            |
| `v5:power:fortitude:invigorating-vitae`       |  2  | Auspex 1    | —            | PG p. 75                  |
| `v5:power:fortitude:toughness`                |  2  | —           | —            | CB p. 258                 |
| `v5:power:fortitude:defy-bane`                |  3  | —           | —            | CB p. 259                 |
| `v5:power:fortitude:fortify-the-inner-facade` |  3  | —           | —            | CB p. 259                 |
| `v5:power:fortitude:valeren`                  |  3  | Auspex 1    | —            | PG p. 75 (CO p. 25 L2→L3) |
| `v5:power:fortitude:draught-of-endurance`     |  4  | —           | —            | CB p. 259                 |
| `v5:power:fortitude:gorgons-scales`           |  4  | —           | —            | PG pp. 75–76              |
| `v5:power:fortitude:flesh-of-marble`          |  5  | —           | —            | CB p. 259                 |
| `v5:power:fortitude:prowess-from-pain`        |  5  | —           | —            | CB p. 260                 |

#### Obfuscate (13)

| Slug                                          | Lvl | Amalgam    | Prerequisite | Source (Printed p.)    |
| :-------------------------------------------- | :-: | :--------- | :----------- | :--------------------- |
| `v5:power:obfuscate:cloak-of-shadows`         |  1  | —          | —            | CB p. 261              |
| `v5:power:obfuscate:silence-of-death`         |  1  | —          | —            | CB p. 261              |
| `v5:power:obfuscate:chimerstry`               |  2  | Presence 1 | —            | CO p. 25; PG pp. 76–77 |
| `v5:power:obfuscate:unseen-passage`           |  2  | —          | —            | CB p. 261              |
| `v5:power:obfuscate:fata-morgana`             |  3  | Presence 2 | —            | CO p. 26; PG p. 77     |
| `v5:power:obfuscate:ghost-in-the-machine`     |  3  | —          | —            | CB p. 262              |
| `v5:power:obfuscate:mask-of-a-thousand-faces` |  3  | —          | —            | CB p. 262              |
| `v5:power:obfuscate:mental-maze`              |  3  | Dominate 1 | —            | PG pp. 77–78           |
| `v5:power:obfuscate:mind-masque`              |  3  | Dominate 2 | —            | PG pp. 78–79           |
| `v5:power:obfuscate:conceal`                  |  4  | Auspex 3   | —            | CB p. 262              |
| `v5:power:obfuscate:vanish`                   |  4  | —          | —            | CB p. 262              |
| `v5:power:obfuscate:cloak-the-gathering`      |  5  | —          | —            | CB p. 263              |
| `v5:power:obfuscate:impostors-guise`          |  5  | —          | —            | CB p. 263              |

#### Oblivion (18 — ALL carry `stainOnRouseFailure: true`, PG p. 85)

| Slug                                     | Lvl | Amalgam     | Prerequisite | Source (Printed p.) |
| :--------------------------------------- | :-: | :---------- | :----------- | :------------------ |
| `v5:power:oblivion:ashes-to-ashes`       |  1  | —           | —            | PG p. 85            |
| `v5:power:oblivion:the-binding-fetter`   |  1  | —           | —            | PG p. 85            |
| `v5:power:oblivion:oblivions-sight`      |  1  | —           | —            | PG p. 85            |
| `v5:power:oblivion:shadow-cloak`         |  1  | —           | —            | PG pp. 85–86        |
| `v5:power:oblivion:arms-of-ahriman`      |  2  | Potence 2   | —            | PG pp. 86–87        |
| `v5:power:oblivion:fatal-prediction`     |  2  | Auspex 2    | —            | PG p. 87            |
| `v5:power:oblivion:shadow-cast`          |  2  | —           | —            | PG p. 87            |
| `v5:power:oblivion:where-the-veil-thins` |  2  | —           | —            | PG pp. 87–88        |
| `v5:power:oblivion:aura-of-decay`        |  3  | —           | —            | PG p. 88            |
| `v5:power:oblivion:passion-feast`        |  3  | Fortitude 2 | —            | PG pp. 88–89        |
| `v5:power:oblivion:shadow-perspective`   |  3  | —           | —            | PG p. 89            |
| `v5:power:oblivion:shadow-servant`       |  3  | Auspex 1    | —            | PG p. 89            |
| `v5:power:oblivion:touch-of-oblivion`    |  3  | —           | —            | PG p. 89            |
| `v5:power:oblivion:necrotic-plague`      |  4  | —           | —            | PG pp. 89–90        |
| `v5:power:oblivion:stygian-shroud`       |  4  | —           | —            | PG p. 90            |
| `v5:power:oblivion:shadow-step`          |  5  | —           | —            | PG pp. 90–91        |
| `v5:power:oblivion:skuld-fulfilled`      |  5  | —           | —            | PG p. 91            |
| `v5:power:oblivion:tenebrous-avatar`     |  5  | —           | —            | PG p. 91            |

#### Potence (13)

| Slug                                | Lvl | Amalgam    | Prerequisite | Source (Printed p.) |
| :---------------------------------- | :-: | :--------- | :----------- | :------------------ |
| `v5:power:potence:lethal-body`      |  1  | —          | —            | CB p. 264           |
| `v5:power:potence:soaring-leap`     |  1  | —          | —            | CB p. 264           |
| `v5:power:potence:prowess`          |  2  | —          | —            | CB p. 264; CE p. 3  |
| `v5:power:potence:relentless-grasp` |  2  | —          | —            | PG p. 79            |
| `v5:power:potence:brutal-feed`      |  3  | —          | —            | CB p. 264; CE p. 3  |
| `v5:power:potence:spark-of-rage`    |  3  | Presence 3 | —            | CB p. 265           |
| `v5:power:potence:uncanny-grip`     |  3  | —          | —            | CB p. 265           |
| `v5:power:potence:wrecker`          |  3  | —          | Prowess      | PG p. 79            |
| `v5:power:potence:crash-down`       |  4  | —          | Soaring Leap | PG p. 79            |
| `v5:power:potence:draught-of-might` |  4  | —          | —            | CB p. 265           |
| `v5:power:potence:earthshock`       |  5  | —          | —            | CB p. 265           |
| `v5:power:potence:fist-of-caine`    |  5  | —          | —            | CB p. 266; CE p. 3  |
| `v5:power:potence:subtle-hammer`    |  5  | —          | —            | PG pp. 79–80        |

#### Presence (13)

| Slug                                    | Lvl | Amalgam    | Prerequisite | Source (Printed p.)             |
| :-------------------------------------- | :-: | :--------- | :----------- | :------------------------------ |
| `v5:power:presence:awe`                 |  1  | —          | —            | CB p. 267                       |
| `v5:power:presence:daunt`               |  1  | —          | —            | CB p. 267                       |
| `v5:power:presence:eyes-of-the-serpent` |  1  | Protean 1  | —            | PG p. 80                        |
| `v5:power:presence:lingering-kiss`      |  2  | —          | —            | CB p. 267; CE pp. 3–4; CO p. 62 |
| `v5:power:presence:melpominee`          |  2  | —          | —            | PG p. 80                        |
| `v5:power:presence:dread-gaze`          |  3  | —          | —            | CB p. 267                       |
| `v5:power:presence:entrancement`        |  3  | —          | —            | CB p. 268                       |
| `v5:power:presence:thrown-voice`        |  3  | Auspex 1   | —            | PG p. 80                        |
| `v5:power:presence:irresistible-voice`  |  4  | Dominate 1 | —            | CB p. 268                       |
| `v5:power:presence:suffuse-the-edifice` |  4  | —          | —            | PG pp. 80–81                    |
| `v5:power:presence:summon`              |  4  | —          | —            | CB p. 268                       |
| `v5:power:presence:majesty`             |  5  | —          | —            | CB p. 268                       |
| `v5:power:presence:star-magnetism`      |  5  | —          | —            | CB p. 269                       |

#### Protean (12)

| Slug                                     | Lvl | Amalgam     | Prerequisite | Source (Printed p.)    |
| :--------------------------------------- | :-: | :---------- | :----------- | :--------------------- |
| `v5:power:protean:eyes-of-the-beast`     |  1  | —           | —            | CB p. 269              |
| `v5:power:protean:weight-of-the-feather` |  1  | —           | —            | CB p. 269              |
| `v5:power:protean:feral-weapons`         |  2  | —           | —            | CB p. 270; CE p. 4     |
| `v5:power:protean:vicissitude`           |  2  | Dominate 2  | —            | CO p. 27; PG pp. 81–82 |
| `v5:power:protean:earth-meld`            |  3  | —           | —            | CB p. 270              |
| `v5:power:protean:fleshcrafting`         |  3  | Dominate 2  | Vicissitude  | CO p. 27; PG pp. 82–83 |
| `v5:power:protean:shapechange`           |  3  | —           | —            | CB p. 270              |
| `v5:power:protean:horrid-form`           |  4  | Dominate 2  | Vicissitude  | CO p. 28; PG p. 83     |
| `v5:power:protean:metamorphosis`         |  4  | —           | —            | CB p. 271              |
| `v5:power:protean:mist-form`             |  5  | —           | —            | CB p. 271; CE p. 4     |
| `v5:power:protean:one-with-the-land`     |  5  | Animalism 2 | Earth Meld   | CO p. 28; PG p. 83     |
| `v5:power:protean:the-unfettered-heart`  |  5  | —           | —            | CB p. 271              |

_(Protean: **12**; Total Powers across all 11 power-bearing Disciplines: 14+13+10+13+13+13+13+18+13+13+12 = **145**)_

### 7. Blood Sorcery Rituals (38 — `data/rules/5th/v5/rituals/`)

| Slug                                        | Lvl | Source (Printed p.) |
| :------------------------------------------ | :-: | :------------------ |
| `v5:ritual:blood-walk`                      |  1  | CB p. 276           |
| `v5:ritual:clinging-of-the-insect`          |  1  | CB p. 276           |
| `v5:ritual:craft-bloodstone`                |  1  | CB p. 276           |
| `v5:ritual:douse-the-fear`                  |  1  | PG p. 99            |
| `v5:ritual:seal-the-brand`                  |  1  | PG p. 99            |
| `v5:ritual:wake-with-evenings-freshness`    |  1  | CB p. 276           |
| `v5:ritual:ward-against-ghouls`             |  1  | CB p. 277           |
| `v5:ritual:as-fog-on-water`                 |  2  | PG p. 100           |
| `v5:ritual:calix-secretus`                  |  2  | PG p. 100           |
| `v5:ritual:communicate-with-kindred-sire`   |  2  | CB p. 277           |
| `v5:ritual:eyes-of-babel`                   |  2  | CB p. 277           |
| `v5:ritual:illuminate-the-trail-of-prey`    |  2  | CB p. 277           |
| `v5:ritual:soporific-touch`                 |  2  | PG p. 100           |
| `v5:ritual:truth-of-blood`                  |  2  | CB p. 277           |
| `v5:ritual:ward-against-spirits`            |  2  | CB p. 278           |
| `v5:ritual:warding-circle-against-ghouls`   |  2  | CB p. 278           |
| `v5:ritual:dagons-call`                     |  3  | CB p. 278           |
| `v5:ritual:deflection-of-wooden-doom`       |  3  | CB p. 278           |
| `v5:ritual:essence-of-air`                  |  3  | CB p. 278           |
| `v5:ritual:fire-in-the-blood`               |  3  | PG pp. 100–101      |
| `v5:ritual:firewalker`                      |  3  | CB p. 279           |
| `v5:ritual:one-with-the-blade`              |  3  | PG p. 101           |
| `v5:ritual:ward-against-lupines`            |  3  | CB p. 279           |
| `v5:ritual:warding-circle-against-spirits`  |  3  | CB p. 279           |
| `v5:ritual:defense-of-the-sacred-haven`     |  4  | CB p. 279           |
| `v5:ritual:eyes-of-the-nighthawk`           |  4  | CB p. 279           |
| `v5:ritual:feast-of-ashes`                  |  4  | PG p. 101           |
| `v5:ritual:guided-memory`                   |  4  | PG pp. 101–102      |
| `v5:ritual:incorporeal-passage`             |  4  | CB p. 280           |
| `v5:ritual:invisible-chains-of-binding`     |  4  | PG p. 102           |
| `v5:ritual:ward-against-cainites`           |  4  | CB p. 280           |
| `v5:ritual:warding-circle-against-lupines`  |  4  | CB p. 280           |
| `v5:ritual:antebrachia-ignium`              |  5  | PG pp. 102–103      |
| `v5:ritual:dominion`                        |  5  | PG p. 103           |
| `v5:ritual:escape-to-true-sanctuary`        |  5  | CB p. 280           |
| `v5:ritual:heart-of-stone`                  |  5  | CB p. 281           |
| `v5:ritual:shaft-of-belated-dissolution`    |  5  | CB p. 281           |
| `v5:ritual:warding-circle-against-cainites` |  5  | CB p. 282           |

### 8. Oblivion Ceremonies (9 — `data/rules/5th/v5/ceremonies/`)

| Slug                                        | Lvl | Prerequisite Power Slug                  | Source (Printed p.) |
| :------------------------------------------ | :-: | :--------------------------------------- | :------------------ |
| `v5:ceremony:the-gift-of-false-life`        |  1  | `v5:power:oblivion:ashes-to-ashes`       | PG p. 92            |
| `v5:ceremony:summon-spirit`                 |  1  | `v5:power:oblivion:the-binding-fetter`   | PG pp. 92–93        |
| `v5:ceremony:awaken-the-homuncular-servant` |  2  | `v5:power:oblivion:where-the-veil-thins` | PG p. 93            |
| `v5:ceremony:compel-spirit`                 |  2  | `v5:power:oblivion:where-the-veil-thins` | PG p. 94            |
| `v5:ceremony:host-spirit`                   |  3  | `v5:power:oblivion:aura-of-decay`        | PG pp. 94–95        |
| `v5:ceremony:shambling-hordes`              |  3  | `v5:power:oblivion:aura-of-decay`        | PG pp. 95–96        |
| `v5:ceremony:bind-the-spirit`               |  4  | `v5:power:oblivion:necrotic-plague`      | PG p. 96            |
| `v5:ceremony:split-the-veil`                |  4  | `v5:power:oblivion:necrotic-plague`      | PG pp. 96–97        |
| `v5:ceremony:lazarene-blessing`             |  5  | `v5:power:oblivion:skuld-fulfilled`      | PG pp. 97–98        |

### 9. Thin-Blood Alchemy Formulae (17 — `data/rules/5th/v5/formulae/`)

> Note: Core Book pp. 285–287 allows developing counterfeit formulae at `formulaLevel = powerLevel + 1` (L2 counterfeits L1, L3→L2, L4→L3, L5→L4). None of the 17 named official formulae below is a direct counterfeit power; omit `counterfeitPower`. `Profane Hieros Gamos` is **Level 3** per `Core Errata V5 2.0.pdf` pp. 4–5!

| Slug                              | Lvl | Counterfeit | Source (Printed p.)                    |
| :-------------------------------- | :-: | :---------- | :------------------------------------- |
| `v5:formula:far-reach`            |  1  | —           | CB pp. 284–285                         |
| `v5:formula:haze`                 |  1  | —           | CB p. 285                              |
| `v5:formula:mercurian-tongue`     |  1  | —           | PG p. 103                              |
| `v5:formula:plug-in`              |  1  | —           | PG pp. 103–104                         |
| `v5:formula:envelop`              |  2  | —           | CB pp. 285–286                         |
| `v5:formula:friends-list`         |  2  | —           | PG p. 104                              |
| `v5:formula:defractionate`        |  3  | —           | CB p. 286                              |
| `v5:formula:mandagloire`          |  3  | —           | PG pp. 104–105                         |
| `v5:formula:profane-hieros-gamos` |  3  | —           | CB p. 285; CE pp. 4–5 (promoted L1→L3) |
| `v5:formula:rumor`                |  3  | —           | PG p. 105                              |
| `v5:formula:tank`                 |  3  | —           | PG p. 105                              |
| `v5:formula:airborne-momentum`    |  4  | —           | CB p. 287                              |
| `v5:formula:short-circuit`        |  4  | —           | PG p. 105                              |
| `v5:formula:toxic-personality`    |  4  | —           | PG pp. 105–106                         |
| `v5:formula:awaken-the-sleeper`   |  5  | —           | CB p. 287; CE p. 5                     |
| `v5:formula:flowering-amaranth`   |  5  | —           | PG p. 106                              |
| `v5:formula:moment-of-clarity`    |  5  | —           | PG p. 106                              |

### 10. Predator Types (16 — `data/rules/5th/v5/predator-types/`)

| Slug                             | Source (Printed p.) |
| :------------------------------- | :------------------ |
| `v5:predator-type:alleycat`      | CB pp. 175–176      |
| `v5:predator-type:bagger`        | CB p. 176           |
| `v5:predator-type:blood-leech`   | CB p. 176; CE p. 5  |
| `v5:predator-type:cleaver`       | CB pp. 176–177      |
| `v5:predator-type:consensualist` | CB p. 177           |
| `v5:predator-type:extortionist`  | PG p. 107           |
| `v5:predator-type:farmer`        | CB p. 177; CE p. 1  |
| `v5:predator-type:graverobber`   | PG p. 108           |
| `v5:predator-type:grim-reaper`   | PG p. 108           |
| `v5:predator-type:montero`       | PG p. 108           |
| `v5:predator-type:osiris`        | CB p. 177           |
| `v5:predator-type:pursuer`       | PG pp. 108–109      |
| `v5:predator-type:sandman`       | CB p. 177           |
| `v5:predator-type:scene-queen`   | CB p. 178           |
| `v5:predator-type:siren`         | CB p. 178           |
| `v5:predator-type:trapdoor`      | PG p. 109           |

### 11. Loresheets (32) & Atomic Tiers (160) — `data/rules/5th/v5/{loresheets,loresheet-tiers}/`

> Every Loresheet parent has **exactly 5** atomic Tier leaves: `v5:loresheet-tier:<sheet>:tier-1`, `tier-2`, `tier-3`, `tier-4`, `tier-5` (`data/rules/5th/v5/loresheet-tiers/<sheet>/tier-1..5.mdx`).

| Loresheet Slug                            | Tier Slugs (`tier-1`..`tier-5`)                                       | Restriction        | Source (Printed p.) |
| :---------------------------------------- | :-------------------------------------------------------------------- | :----------------- | :------------------ |
| `v5:loresheet:the-bahari`                 | `v5:loresheet-tier:the-bahari:tier-1`..`tier-5`                       | —                  | CB p. 382; CE p. 5  |
| `v5:loresheet:theo-bell`                  | `v5:loresheet-tier:theo-bell:tier-1`..`tier-5`                        | —                  | CB p. 383           |
| `v5:loresheet:cainite-heresy`             | `v5:loresheet-tier:cainite-heresy:tier-1`..`tier-5`                   | —                  | CB p. 384           |
| `v5:loresheet:carna`                      | `v5:loresheet-tier:carna:tier-1`..`tier-5`                            | —                  | CB p. 385           |
| `v5:loresheet:the-circulatory-system`     | `v5:loresheet-tier:the-circulatory-system:tier-1`..`tier-5`           | —                  | CB p. 386           |
| `v5:loresheet:convention-of-thorns`       | `v5:loresheet-tier:convention-of-thorns:tier-1`..`tier-5`             | —                  | CB p. 387           |
| `v5:loresheet:the-first-inquisition`      | `v5:loresheet-tier:the-first-inquisition:tier-1`..`tier-5`            | —                  | CB p. 388           |
| `v5:loresheet:golconda`                   | `v5:loresheet-tier:golconda:tier-1`..`tier-5`                         | —                  | CB p. 389           |
| `v5:loresheet:descendant-of-hardestadt`   | `v5:loresheet-tier:descendant-of-hardestadt:tier-1`..`tier-5`         | Ventrue            | CB p. 390           |
| `v5:loresheet:descendant-of-helena`       | `v5:loresheet-tier:descendant-of-helena:tier-1`..`tier-5` _(Stage 0)_ | Toreador           | CB p. 391           |
| `v5:loresheet:sect-war-veteran`           | `v5:loresheet-tier:sect-war-veteran:tier-1`..`tier-5`                 | —                  | CB p. 392           |
| `v5:loresheet:the-trinity`                | `v5:loresheet-tier:the-trinity:tier-1`..`tier-5`                      | —                  | CB p. 393           |
| `v5:loresheet:jeanette-therese-voerman`   | `v5:loresheet-tier:jeanette-therese-voerman:tier-1`..`tier-5`         | —                  | CB p. 394           |
| `v5:loresheet:the-week-of-nightmares`     | `v5:loresheet-tier:the-week-of-nightmares:tier-1`..`tier-5`           | —                  | CB p. 395           |
| `v5:loresheet:rudi`                       | `v5:loresheet-tier:rudi:tier-1`..`tier-5`                             | —                  | CB p. 396           |
| `v5:loresheet:descendant-of-tyler`        | `v5:loresheet-tier:descendant-of-tyler:tier-1`..`tier-5`              | Brujah             | CB p. 397; CE p. 5  |
| `v5:loresheet:descendant-of-zelios`       | `v5:loresheet-tier:descendant-of-zelios:tier-1`..`tier-5`             | Nosferatu          | CB p. 398; CE p. 5  |
| `v5:loresheet:descendant-of-vasantasena`  | `v5:loresheet-tier:descendant-of-vasantasena:tier-1`..`tier-5`        | Malkavian          | CB p. 399; CE p. 5  |
| `v5:loresheet:high-clan`                  | `v5:loresheet-tier:high-clan:tier-1`..`tier-5`                        | —                  | CB p. 400; CE p. 5  |
| `v5:loresheet:low-clan`                   | `v5:loresheet-tier:low-clan:tier-1`..`tier-5`                         | —                  | CB p. 401; CE p. 5  |
| `v5:loresheet:ambrus-maropis`             | `v5:loresheet-tier:ambrus-maropis:tier-1`..`tier-5`                   | —                  | CB p. 402; CE p. 5  |
| `v5:loresheet:carmelita-neillson`         | `v5:loresheet-tier:carmelita-neillson:tier-1`..`tier-5`               | —                  | CB p. 403; CE p. 5  |
| `v5:loresheet:fiorenza-savona`            | `v5:loresheet-tier:fiorenza-savona:tier-1`..`tier-5`                  | —                  | CB p. 404; CE p. 5  |
| `v5:loresheet:descendant-of-karl-schrekt` | `v5:loresheet-tier:descendant-of-karl-schrekt:tier-1`..`tier-5`       | Tremere            | CB p. 405; CE p. 5  |
| `v5:loresheet:descendant-of-xaviar`       | `v5:loresheet-tier:descendant-of-xaviar:tier-1`..`tier-5`             | Gangrel            | CB p. 406; CE p. 5  |
| `v5:loresheet:bankers-of-dunsirn`         | `v5:loresheet-tier:bankers-of-dunsirn:tier-1`..`tier-5`               | Hecata (Bloodline) | PG p. 223           |
| `v5:loresheet:children-of-tenochtitlan`   | `v5:loresheet-tier:children-of-tenochtitlan:tier-1`..`tier-5`         | Hecata (Bloodline) | PG p. 224           |
| `v5:loresheet:flesh-eaters`               | `v5:loresheet-tier:flesh-eaters:tier-1`..`tier-5`                     | Hecata (Bloodline) | PG p. 225           |
| `v5:loresheet:harbingers-of-ashur`        | `v5:loresheet-tier:harbingers-of-ashur:tier-1`..`tier-5`              | Hecata (Bloodline) | PG p. 226           |
| `v5:loresheet:la-famiglia-giovanni`       | `v5:loresheet-tier:la-famiglia-giovanni:tier-1`..`tier-5`             | Hecata (Bloodline) | PG p. 227           |
| `v5:loresheet:the-gorgons`                | `v5:loresheet-tier:the-gorgons:tier-1`..`tier-5`                      | Hecata (Bloodline) | PG p. 228           |
| `v5:loresheet:nasyon-san-an`              | `v5:loresheet-tier:nasyon-san-an:tier-1`..`tier-5`                    | Hecata (Bloodline) | PG p. 229           |

_(Note: `Companion.pdf` contains **0** Loresheets. All 25 Core + 7 Players Guide = **32 Loresheets / 160 Tiers**.)_

### 12. 2-Segment Category Overviews (8), Core V5 System Rules (20) & Embedded Effects (NO Standalone `effects/`)

#### 2-Segment Category Overviews (`kind: rule:system` — zero URLs, no redundant `:rule:` segment)

| Slug                      | File Path                                    | Notes                                                                            |
| :------------------------ | :------------------------------------------- | :------------------------------------------------------------------------------- |
| `5th:attributes`          | `data/rules/5th/shared/attributes.mdx`       | Shared across V5/W5/H5 (`/5th/shared/attributes/`)                               |
| `5th:skills`              | `data/rules/5th/shared/skills.mdx`           | Shared across V5/W5/H5 (`/5th/shared/skills/`)                                   |
| `v5:advantages-and-flaws` | `data/rules/5th/v5/advantages-and-flaws.mdx` | Overview of Merits, Flaws, Backgrounds & Loresheets                              |
| `v5:clans`                | `data/rules/5th/v5/clans.mdx`                | Overview of V5 clans, Banes, Compulsions, Caitiff & Thin-Bloods                  |
| `v5:coterie`              | `data/rules/5th/v5/coterie.mdx`              | Replaces `v5:rule:coterie-and-domain` (Chasse, Lien, Portillon, Types)           |
| `v5:disciplines`          | `data/rules/5th/v5/disciplines.mdx`          | Replaces `v5:rule:discipline-rules` (learning, using, Amalgams, BP cap)          |
| `v5:loresheets`           | `data/rules/5th/v5/loresheets.mdx`           | Unifies Loresheets & Bloodlines (replaces `v5:background:loresheet`/`bloodline`) |
| `v5:predator-types`       | `data/rules/5th/v5/predator-types.mdx`       | Overview of Predator Types and hunting pool selection                            |

#### Core V5 System Rules (20 — `data/rules/5th/v5/rules/`)

| Slug                                         | Topic                                         | Source (Printed p.)                                       |
| :------------------------------------------- | :-------------------------------------------- | :-------------------------------------------------------- |
| `v5:rule:simple-tests-and-taking-half`       | Dice pool, criticals, Take Half, margin       | CB pp. 117–122; CO p. 62                                  |
| `v5:rule:contests-and-conflicts`             | Physical & social combat, Bite Attacks, Cover | CB pp. 123–127, 213, 295–305; CE pp. 2, 5                 |
| `v5:rule:experience-and-improvement`         | XP costs (incl. Caitiff/TBA overrides)        | CB pp. 130–132; PG pp. 103, 124                           |
| `v5:rule:character-creation`                 | Attributes (3×3/4×2), Skills, Advantages      | CB pp. 135–154; CE p. 1                                   |
| `v5:rule:convictions-and-touchstones`        | Tenets, Convictions, Touchstone damage/loss   | CB pp. 172–173, 239–240; CE p. 3; PG pp. 205–211          |
| `v5:rule:hunger-and-rouse`                   | Hunger track, Rouse Checks, Hunger 5 lock     | CB pp. 205–206, 211                                       |
| `v5:rule:messy-critical-and-bestial-failure` | Hunger 1s/10s & Compulsion triggers           | CB pp. 207–208; CO p. 62                                  |
| `v5:rule:slaking-hunger`                     | Feeding sources table, harmful drinks         | CB pp. 211–213                                            |
| `v5:rule:generation`                         | Generation limits & Blood Potency bounds      | CB pp. 57, 214; CE p. 1                                   |
| `v5:rule:blood-potency`                      | BP 0–10 table (Surge, Mend, Bonus, Severity)  | CB pp. 215–217; CO pp. 61, 63                             |
| `v5:rule:gifts-of-the-blood`                 | Blush of Life, Blood Surge, Mending Damage    | CB pp. 217–219 _(embeds `blood-surge` & `blush-of-life`)_ |
| `v5:rule:frenzy`                             | Fury, Hunger, Terror (Rötschreck), Riding     | CB pp. 219–220 _(embeds `frenzy-active`)_                 |
| `v5:rule:bane-fire-sunlight-stakes`          | Sunlight, Fire, Stakes, Torpor, Final Death   | CB pp. 221–224; CE p. 2                                   |
| `v5:rule:resonance`                          | Four humors, temperaments, Dyscrasia, XP      | CB pp. 226–231; CE p. 3 _(embeds `intense-temperament`)_  |
| `v5:rule:blood-bonds`                        | Bond Strength 1–6, defiance, breaking bonds   | CB pp. 58, 233–234; CE p. 1                               |
| `v5:rule:ghouls`                             | Mortal/animal ghouls, Level 1 power, aging    | CB p. 234; CE p. 2; CO pp. 49–58; PG pp. 137–143          |
| `v5:rule:humanity-and-remorse`               | Humanity 0–10 table, Stains, Remorse, Wassail | CB pp. 239–241; CE p. 3                                   |
| `v5:rule:diablerie`                          | Contests, 5 XP/success rule, aura duration    | CB p. 241; CE pp. 2–3                                     |
| `v5:rule:memoriam`                           | Flashbacks, One-Roll & Guided Memoriam        | CB pp. 311–313; PG pp. 212–213                            |
| `v5:rule:projects-and-standard-feats`        | Standard Feats & downtime Projects            | CB pp. 409–429; CE p. 5; PG pp. 214–215                   |

#### Embedded Core Effects (NO standalone `effects/` files — `effects[]` frontmatter in owning rule)

| Effect Slug                     | Owning Rule `.mdx`             | Purpose                                      | Source (Printed p.)     |
| :------------------------------ | :----------------------------- | :------------------------------------------- | :---------------------- |
| `v5:effect:blood-surge`         | `rules/gifts-of-the-blood.mdx` | +1..+6 dice (by BP) on 1 roll, 1 Rouse Check | CB p. 218; CO pp. 61,63 |
| `v5:effect:blush-of-life`       | `rules/gifts-of-the-blood.mdx` | Mortal semblance for 1 night, 1 Rouse Check  | CB p. 218               |
| `v5:effect:frenzy-active`       | `rules/frenzy.mdx`             | Ignore wound penalties, physical Disciplines | CB p. 220               |
| `v5:effect:intense-temperament` | `rules/resonance.mdx`          | +1 die matching Resonance Discipline pool    | CB p. 228; CE p. 3      |

> **Legacy Standalone Effects Removed (Phase 5.2):** Standalone `w5:effect:crinos-form` (`crinos-form.mdx`) and `wod20:effect:wound-penalty` (`wound-penalty.mdx`) were deleted along with `RuleKind.RuleEffect` and all `effects/` directories. They will be re-embedded inside their owning W5 / 20th rule `.mdx` files during Phases 6 and 8.

---

### Manifest Totals Summary

| Category                 |   Count | Notes                                                                                                           |
| :----------------------- | ------: | :-------------------------------------------------------------------------------------------------------------- |
| Clans & Lineages         |      16 | 14 Clans + Caitiff + Thin-Blood                                                                                 |
| Banes                    |      28 | 14 primary + 14 Players Guide variant                                                                           |
| Compulsions              |      18 | 4 universal + 14 clan                                                                                           |
| Disciplines              |      12 | Includes Oblivion & Thin-Blood Alchemy                                                                          |
| Backgrounds              |      12 | True Backgrounds only (`Bloodline` & `Loresheet` unified inside `v5:loresheets`)                                |
| Merits                   |      78 | Standard, Haven, Caitiff (5; `death-proof` skipped), Ghoul, Thin-Blood, Coterie                                 |
| Flaws                    |      77 | Standard, Haven, Caitiff, Ghoul, Thin-Blood, Coterie                                                            |
| Discipline Powers        |     145 | 11 power-bearing Disciplines (Levels 1–5)                                                                       |
| Blood Sorcery Rituals    |      38 | Core (26) + Players Guide (12)                                                                                  |
| Oblivion Ceremonies      |       9 | Players Guide (all linked to `prerequisitePower` slugs)                                                         |
| Thin-Blood Alchemy Form. |      17 | Core (7, `Profane Hieros Gamos` L3) + Players Guide (10)                                                        |
| Predator Types           |      16 | Core (10) + Players Guide (6)                                                                                   |
| Loresheets               |      32 | Core (25, incl. 10 Errata 2.0 bonus) + PG (7)                                                                   |
| Loresheet Tiers          |     160 | 5 atomic leaves per Loresheet (`tier-1`..`tier-5`)                                                              |
| Core V5 System Rules     |      20 | Core Book + Errata 2.0 + Companion + PG (embed 4 core effects in owning rules)                                  |
| 2-Segment Overviews      |       8 | `5th:attributes`, `5th:skills`, `v5:{advantages-and-flaws,clans,coterie,disciplines,loresheets,predator-types}` |
| Shared 5th Attributes    |       9 | `5th:attribute:*` under `data/rules/5th/shared/attributes/`                                                     |
| Shared 5th Skills        |      27 | `5th:skill:*` under `data/rules/5th/shared/skills/`                                                             |
| Standalone Effects       |       0 | Removed (`RuleKind.RuleEffect` & legacy W5 `crinos-form.mdx` / 20th `wound-penalty.mdx` deleted)                |
| **All Compiled Rules**   | **722** | **`5th: 722`, `20th: 0`, `cod: 0`; `148` embedded effects**                                                     |

---

## Wave 1 — Atomic Leaves (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory        | Scope                                                                                     | Status |
| :------- | :------------------------------- | :---------------------------------------------------------------------------------------- | :----- |
| **W1-A** | `data/rules/5th/v5/banes/`       | All 14 primary Banes + 14 Players Guide alternate Banes (incl. Stage 0)                   | `[x]`  |
| **W1-B** | `data/rules/5th/v5/compulsions/` | 4 Universal + 14 Clan Compulsions (incl. Stage 0 verified)                                | `[x]`  |
| **W1-C** | `data/rules/5th/v5/disciplines/` | All 12 Discipline parent `.mdx` files (incl. `oblivion.mdx` & `protean.mdx`)              | `[x]`  |
| **W1-D** | `data/rules/5th/v5/merits/`      | 78 Merits built (`v5:merit:death-proof` skipped — stub on PG p. 234 with no prose)        | `[x]`  |
| **W1-E** | `data/rules/5th/v5/flaws/`       | All 77 Flaws (Core + PG + Haven + Caitiff + Ghoul + Thin-Blood + Coterie)                 | `[x]`  |
| **W1-F** | `data/rules/5th/v5/backgrounds/` | 12 true Backgrounds (`Bloodline` & `Loresheet` unified into `v5:loresheets` in Phase 5.2) | `[x]`  |

### Wave 1 Gate

- [x] `pnpm format && pnpm lint`
- [x] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [x] `pnpm --filter @realm/content audit:originality`
- [x] Independent Verifier 1 audit complete (Oracle accuracy, errata, effects, zero Dark Pack tags in `.mdx`).

---

## Wave 2 — Scoped Leaves (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory                                  | Scope                                                                | Status |
| :------- | :--------------------------------------------------------- | :------------------------------------------------------------------- | :----- |
| **W2-A** | `data/rules/5th/v5/powers/{animalism,auspex,celerity}/`    | 40 Powers (Animalism 14, Auspex 13, Celerity 13)                     | `[x]`  |
| **W2-B** | `data/rules/5th/v5/powers/{dominate,fortitude,obfuscate}/` | 39 Powers (Dominate 13, Fortitude 13 incl. Valeren L3, Obfuscate 13) | `[x]`  |
| **W2-C** | `data/rules/5th/v5/powers/{potence,presence,protean}/`     | 38 Powers (Potence 13, Presence 13, Protean 12)                      | `[x]`  |
| **W2-D** | `data/rules/5th/v5/powers/{blood-sorcery,oblivion}/`       | 28 Powers (Blood Sorcery 10, Oblivion 18 w/ `stainOnRouseFailure`)   | `[x]`  |
| **W2-E** | `data/rules/5th/v5/rituals/`                               | 38 Blood Sorcery Rituals (Core 26 + Players Guide 12)                | `[x]`  |
| **W2-F** | `data/rules/5th/v5/ceremonies/`                            | 9 Oblivion Ceremonies (verify `prerequisitePower` cross-refs)        | `[x]`  |
| **W2-G** | `data/rules/5th/v5/formulae/`                              | 17 Thin-Blood Alchemy Formulae (Core 7 + PG 10)                      | `[x]`  |
| **W2-H** | `data/rules/5th/v5/loresheet-tiers/`                       | 160 atomic `tier-1..5.mdx` leaves for all 32 included Loresheets     | `[x]`  |

### Wave 2 Gate

- [x] `pnpm format && pnpm lint`
- [x] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [x] `pnpm --filter @realm/content audit:originality`
- [x] Independent Verifier 2 audit complete (Rouse counts, Oblivion stains, Amalgams, dice pools, effects, originality).

---

## Wave 3 — Composite Parents & Core Rules (Parallel, Disjoint Folders)

| Worker   | Exclusive Owned Directory           | Scope                                                                                               | Status |
| :------- | :---------------------------------- | :-------------------------------------------------------------------------------------------------- | :----- |
| **W3-A** | `data/rules/5th/v5/clans/`          | All 14 Clans + Caitiff + Thin-Blood referencing Wave 1 slugs                                        | `[x]`  |
| **W3-B** | `data/rules/5th/v5/predator-types/` | All 16 Core + Players Guide Predator Types (`grantsAdvantages`/`Flaws`)                             | `[x]`  |
| **W3-C** | `data/rules/5th/v5/loresheets/`     | All 32 Loresheet parent files referencing Wave 2 tier slugs                                         | `[x]`  |
| **W3-D** | `data/rules/5th/v5/rules/`          | 20 Core V5 system rules (embed the 4 core effects in owning rules; `effects/` removed in Phase 5.2) | `[x]`  |

### Wave 3 & Final V5 Pilot Gate

- [x] `pnpm format && pnpm lint`
- [x] `pnpm --filter @realm/common test`
- [x] `pnpm --filter @realm/content build && pnpm --filter @realm/content test`
- [x] `pnpm --filter @realm/content audit:originality`
- [ ] `pnpm --filter @realm/core test` (static effect dry-run resolves against fixture Vampire5th characters — runs with Phase 4 Homebrew/Core dry-run)
- [x] `pnpm --filter @realm/codex build` (all V5 pages + Pagefind + website-only Dark Pack footer — 703 HTML pages, 702 Pagefind indexed)
- [x] Independent Verifier 3 sign-off recorded.
- [x] Mark Phase 5 `[x]` in [MASTER_PLAN.md](../MASTER_PLAN.md).

---

## Refinement Waves (Phase 5.1 & Phase 5.2 — v2 Standards)

| Phase / Wave | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Status                                     |
| :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------- |
| **5.1-A**    | Removed `Related Entries` footer grids, `rod-meta-grid` stat boxes, `rod-tag-row` tag pills, and sentinel leaks; added `<RuleLink label="..." />` and `linkFormat: "rule-uri"` / `"bold"` contract.                                                                                                                                                                                                                                                                       | `[x]`                                      |
| **5.1-B**    | Authored 9 shared `5th:attribute:*` and 27 shared `5th:skill:*` traits (with structured `ratings[]`); updated all 686 V5 files for body-first frontmatter parity and smart inline `<RuleLink />` links.                                                                                                                                                                                                                                                                   | `[x]`                                      |
| **5.1-C**    | Set global `tableOfContents: false` / `pagination: false`; built dynamic V5 IA (`Overview`, `World`, `Characters`, `Coterie`, `Rules`), Disciplines/Backgrounds/Merits/Flaws hubs, and updated governance docs.                                                                                                                                                                                                                                                           | `[x]`                                      |
| **5.2-W1**   | Added 8 concise 2-segment category overviews (`5th:attributes`, `5th:skills`, `v5:clans`, `v5:disciplines`, `v5:predator-types`, `v5:advantages-and-flaws`, `v5:loresheets`, `v5:coterie`), removed `RuleKind.RuleEffect` and all standalone `effects/` dirs (incl. legacy W5 `crinos-form.mdx` & 20th `wound-penalty.mdx`), embedded the 4 core V5 effects into owning rules, and removed `v5:background:loresheet` & `v5:background:bloodline` (`12` true Backgrounds). | `[x]`                                      |
| **5.2-W2**   | Flattened Codex sidebar (no giant dropdowns), added `<RuleCardGrid />` SVG crest/icon grids (`Clans`, `Disciplines`, `Loresheets`) and clean `<RuleAccordionList showPageLink={false} />` expandables, moved shared index pages to `/5th/shared/{attributes,skills}/`, and codified v2 standards across all 6 governance/plan Markdown files.                                                                                                                             | `[x]` _(pending final `@verifier-3` gate)_ |

### Verified Phase 5.2 Totals

- **Compiled rules:** **`722`** (`5th: 722`, `20th: 0`, `cod: 0`)
- **Embedded effects:** **`148`** (`0` standalone `effects/` directories; legacy W5 `crinos-form.mdx` & 20th `wound-penalty.mdx` deleted)
- **True Backgrounds (`RuleKind.V5Background`):** **`12`** (Bloodlines unified inside `v5:loresheets`)
- **2-segment category overviews:** **`8`** (`5th:attributes`, `5th:skills`, `v5:advantages-and-flaws`, `v5:clans`, `v5:coterie`, `v5:disciplines`, `v5:loresheets`, `v5:predator-types`)
- **Oracle citation & originality audit:** **`1,271`** verified printed pages, **`0`** originality issues
- **Codex dist hygiene (re-verified by `@verifier-3`):** `0` `/effects/` pages or links, `0` stale `/rules/discipline-rules/`, `/rules/coterie-and-domain/`, `/backgrounds/loresheet/`, `/backgrounds/bloodline/`, `/5th/v5/attributes/`, or `/5th/v5/skills/` pages/links, `0` `@@ROD` / `RODCODE` / PUA sentinels / `Related Entries` / `rod-meta-grid` / `rod-tag-row` / `href="rule:"`
