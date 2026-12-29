import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  EffectCategory,
  EffectSourceKind,
  RealmError,
  Splat,
} from "@realm/common";
import {
  StaticContentEffectProvider,
  loadAllStaticEffects,
  parseEffectsFromMdx,
} from "../src";

describe("Static Content Effect Loader (@realm/content)", () => {
  it("loads all embedded official V5 effects from data/rules/", () => {
    const effects = loadAllStaticEffects();

    expect(effects.has("v5:bane:aesthetic-fixation")).toBe(true);
    expect(effects.has("v5:effect:blood-surge")).toBe(true);
    expect(effects.has("v5:effect:blush-of-life")).toBe(true);
    expect(effects.has("v5:effect:frenzy-active")).toBe(true);
    expect(effects.has("v5:effect:intense-temperament")).toBe(true);
    expect(effects.has("w5:form:crinos")).toBe(false);
    expect(effects.has("wod20:system:wound-penalty")).toBe(false);
  });

  it("queries and filters effects via StaticContentEffectProvider", async () => {
    const provider = new StaticContentEffectProvider();

    const bloodSurge = await provider.getByRef(
      EffectSourceKind.Content,
      "v5:effect:blood-surge"
    );
    expect(bloodSurge?.name).toBe("Blood Surge");

    const v5Banes = await provider.listAvailable({
      splat: Splat.Vampire5th,
      category: EffectCategory.Bane,
    });
    expect(v5Banes.some((e) => e.refId === "v5:bane:aesthetic-fixation")).toBe(
      true
    );

    const search = await provider.listAvailable({ search: "temperament" });
    expect(
      search.some((e) => e.refId === "v5:effect:intense-temperament")
    ).toBe(true);
  });

  it("skips markdown files without YAML frontmatter cleanly", () => {
    expect(parseEffectsFromMdx("# Just Lore\nNo frontmatter here.")).toEqual(
      []
    );
  });

  it("throws RealmError on invalid effect schema or duplicate slugs", () => {
    expect(() =>
      parseEffectsFromMdx(
        `---
title: Bad
effects:
  - name: Missing Slug
---
# Bad`,
        "bad.mdx"
      )
    ).toThrow(RealmError);

    const tempDir = mkdtempSync(join(tmpdir(), "realm-effects-dup-"));
    try {
      const content = `---
title: Dup
effects:
  - slug: dup:test
    name: Duplicate
---`;
      writeFileSync(join(tempDir, "a.mdx"), content, "utf-8");
      writeFileSync(join(tempDir, "b.mdx"), content, "utf-8");
      expect(() => loadAllStaticEffects(tempDir)).toThrow(RealmError);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
