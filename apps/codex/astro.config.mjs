// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

// https://astro.build/config
export default defineConfig({
  site: "https://codex.realmofdarkness.test",
  output: "static",
  integrations: [
    starlight({
      title: "Realm of Darkness Codex",
      description:
        "Unofficial fan-created Tabletop RPG reference codex powered by validated rules from @realm/content.",
      components: {
        Footer: "./src/components/overrides/Footer.astro",
      },
      sidebar: [
        {
          label: "Codex",
          items: [{ label: "Home", link: "/" }],
        },
        {
          label: "5th Edition — Vampire (V5)",
          items: [
            { label: "V5 Overview", link: "/5th/v5/" },
            {
              label: "Lineage & Banes",
              items: [
                { label: "Clans", link: "/5th/v5/clans/" },
                { label: "Banes", link: "/5th/v5/banes/" },
                { label: "Compulsions", link: "/5th/v5/compulsions/" },
                { label: "Predator Types", link: "/5th/v5/predator-types/" },
              ],
            },
            {
              label: "Disciplines & Blood Magic",
              items: [
                { label: "Disciplines", link: "/5th/v5/disciplines/" },
                { label: "Blood Sorcery Rituals", link: "/5th/v5/rituals/" },
                { label: "Oblivion Ceremonies", link: "/5th/v5/ceremonies/" },
                { label: "Thin-Blood Formulae", link: "/5th/v5/formulae/" },
              ],
            },
            {
              label: "Advantages & Lore",
              items: [
                { label: "Loresheets", link: "/5th/v5/loresheets/" },
                { label: "Merits", link: "/5th/v5/merits/" },
                { label: "Flaws", link: "/5th/v5/flaws/" },
                { label: "Backgrounds", link: "/5th/v5/backgrounds/" },
              ],
            },
            {
              label: "Core Mechanics",
              items: [
                { label: "System Rules", link: "/5th/v5/rules/" },
                { label: "Standalone Effects", link: "/5th/v5/effects/" },
              ],
            },
          ],
        },
      ],
    }),
  ],
});
