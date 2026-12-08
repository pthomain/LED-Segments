# Palette Studio

A standalone, dependency-free web editor for LED-Segments palettes.

**[Open the live studio](https://pthomain.github.io/LED-Segments/)** — no installation or board connection required.

## Run locally

From the repository root:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory web/palette-studio
```

Open <http://127.0.0.1:8766/>. No package installation, firmware build, or board connection is needed.
The page can also be hosted as static files; it requires an HTTP server because it uses JavaScript modules.

## Generate and preview

- Adjust Base, Amplitude, Cycles and Phase independently for red, green and blue. Link RGB channels to edit them together.
- Start with Classic or Ocean, choose a shared preset, or generate a random palette.
- Traditional Christmas presets: Holly & Gold, Velvet Ribbon, Lantern Pine, Midnight Bells, Winter Berries and Christmas Eve. These recipes reproduce the approved two- and three-colour previews.
- The dropdown has **Traditional Christmas**, **Scandi · Vibrant** and **Other** groups. Vibrant keeps Fir & Brass, Winter Dusk, and Juniper Mist unchanged. The five Other presets are Classic, Ocean, Candlelight, Frosted Night and Mulled Wine. The Muted presets, Birch & Stone, Nordic Linen and Rosewood have been removed.
- Inspect the cyclic gradient, all 16 swatches, RGB sample curves, animated 35-LED strip and flowing noise field. Click a swatch to copy its hex value.
- Pause animation for comparison. Reduced-motion preferences are respected.
- The current palette is restored from browser storage on reload. Exact legacy saved selections of retired presets move to Fir & Brass (Vibrant); custom colours, custom names and deliberately imported palettes are preserved. Previously saved custom or imported documents, including former Muted, Birch & Stone, Nordic Linen and Rosewood colours, keep their coefficients. Import a cosine JSON palette to continue editing it.

## Export to LED-Segments

Choose **C++** to copy or download a named `LEDSegments::Palette` containing a `CRGBPalette16`.
Include the exported header from your display specification and use the named palette in its palette selection.
Generation happens in the browser: the colour data is 48 precomputed RGB bytes, with no cosine calculation per pixel. Exported headers use `#pragma once` and C++17 `inline const` to share one named palette across translation units.

Choose **JSON** to save the coefficients, display name and generated entries. This matches PolarShader's cosine-palette document shape;
imports validate coefficients and regenerate the entries so an old or edited entry array cannot disagree with the sliders.
Raw palettes and complete PolarShader scene files are not coefficient documents and are not imported.

## Math and preview fidelity

The generator was copied from PolarShader's `web/sketches/composer/palette.js` at commit `f31489c`, retaining its GPL-3.0-or-later license and Pierre Thomain's copyright.
It uses Inigo Quilez's cosine-palette formula for each RGB channel:

```text
round(255 * clamp(a + b * cos(2 * PI * (c * t + d)), 0, 1))
t = i / 16, i = 0 .. 15
```

The 16 generated RGB triples are the export contract. Offset, amplitude and phase range from 0 to 1; frequency ranges from 0 to 4.
Fractional frequencies are supported. The first entry repeats at the gradient's end to show FastLED's cyclic palette indexing.

LED and noise previews sample those 16 entries using FastLED 3.10's byte interpolation (`LINEARBLEND`, `FASTLED_SCALE8_FIXED=1`, brightness 255).
The CSS gradient shows the same stop positions with continuous browser interpolation. The noise field is an illustrative JavaScript value-noise study,
not an emulation of FastLED's `inoise8`, Lightbox geometry, brightness calibration, or sparkle mask.

## Palette sets

The three Scandinavian Vibrant recipes retain their original IDs, names, rounded coefficients and all 144 RGB bytes.
They are explicit canonical recipes; the removed Muted recipes are not needed to generate them.
Names ending in `(Vibrant)` identify their set in saved palettes and exports.

Traditional Christmas adds six punchier two- and three-colour recipes with the exact coefficients and 16-entry RGB palettes used in the approved previews.
All sets use the same cosine generator. Firmware consumes baked RGB values and performs no coefficient transformation at runtime.

## Keep firmware and website palettes in sync

`web/palette-studio/model.js` is the canonical coefficient source for both the website and the shared firmware catalog.
The twelve shared palettes comprise Candlelight, Frosted Night and Mulled Wine, three Vibrant Scandinavian palettes and six Traditional Christmas palettes.
Classic and Ocean remain available as web-only presets.

After changing a shared preset, run these commands from the repository root and include the regenerated header with the change:

```sh
node tools/generate-studio-palettes.mjs
node tools/generate-studio-palettes.mjs --check
node --test tools/test-studio-palettes.mjs
```

The generator writes `src/engine/palette/StudioPalettes.h`, containing `LEDSegments::STUDIO_PALETTES` and twelve named palette references.
It uses the same cosine helper as the website; there are no separate firmware coefficient overrides.
`STUDIO_SCANDI_VIBRANT_PALETTES` (`std::array<const Palette*, 3>`) and `STUDIO_TRADITIONAL_PALETTES` (`std::array<const Palette*, 6>`) reference the catalog without duplicating RGB storage. Named references such as `STUDIO_MIDNIGHT_BELLS_PALETTE` select individual palettes. No Muted palette or alias is included in the generated header.

To sync a paired library checkout, choose its header path:

```sh
node tools/generate-studio-palettes.mjs --output /path/to/paired/LED-Segments/src/engine/palette/StudioPalettes.h
```

`--check` can also be combined with `--output` to verify that copy. Generation leaves an unchanged file untouched, preserving its timestamp.
CI verifies freshness and all 576 RGB bytes across the twelve shared palettes before publishing the site, so a stale firmware catalog blocks deployment.

## Checks

```sh
cd web/palette-studio
npm test
```

Tests use Node's built-in runner and require no downloaded dependencies. They cover full-byte parity with the source palette,
clipping, fractional frequencies, coefficient validation, JSON round trips, C++ escaping, and cyclic FastLED sampling.

## GitHub Pages

The `Publish Palette Studio` workflow runs the web tests and shared firmware freshness/parity checks, then publishes the five runtime files whenever the studio, palette generator, generated header or workflow changes on `master`.
It can also be run manually from GitHub Actions. GitHub Pages uses the Actions publishing source; the site lives at
<https://pthomain.github.io/LED-Segments/>. Tests, package metadata and repository source files are not included in the deployed artifact.
