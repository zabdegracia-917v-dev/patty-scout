# Design system — Scout

## Direction (2026-11-25)

Scout looks like **AgentBase Studio**: the APC Design System's **Kowloon** theme, chosen by
the person over 917V's base theme (Stockholm) and the original Nova.

- **Colour:** Electric Indigo `#4837FF` actions, Neon Orange `#F75B04` accent, Light Plum
  `#D1CDFF` highlights, Asphalt `#212030`, Haze `#5F5F6B`, Fine China `#F9F9F9`; validation
  colours from APC core (Lime, Bright Rose, Daisy). Light and dark both ship.
- **Type:** Rethink Sans for all text; Bricolage Grotesque for page titles (`h1`), per
  Kowloon's typography note. Both bundled at build time by next/font (`apps/web/app/theme/fonts.ts`),
  so browsers never contact Google.
- **Layout:** inbox-like and dense (list on the left, detail on the right), Astryx components.

## How it is wired

- Kowloon's 46 semantic roles (light + dark) come from the vendored APC tokens
  (`apps/web/app/theme/apc.tokens.json`, prefix `kw`); nothing was invented.
- `scripts/build-apc-theme.mjs` now builds Kowloon and emits each font as
  `var(--font-<family-slug>, '<Family>')`, plus `--font-family-display`.
- `apps/web/app/globals.css` gives `h1` the display family.
- Switching back: `pnpm set-theme nova` (or any theme), then load that theme's fonts in
  `apps/web/app/theme/fonts.ts`; otherwise it falls back to the system font, as before.

## Not done

- No AgentBase or 917V logo: brand assets were not provided. A logo file can be added to the
  header when available.
- Astryx keeps its own component sizes; APC/Kowloon supplies colour, type and surfaces.
