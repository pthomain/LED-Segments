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

- The picker shows exactly the eleven palettes used by the app: three **Scandi · Vibrant**, six **Traditional Christmas**, Mulled Wine and Rainbow, plus **Custom palette**.
- Rainbow has a 20% scene-selection chance; every other app palette has 8%. The app chooses one shared palette for Ground, Sky and enabled Stars in each scene. The picker labels and selected-palette note show these probabilities.
- Fir & Brass (Vibrant) opens by default when there is no saved document. Adjust Base, Amplitude, Cycles and Phase independently for editable cosine palettes; link RGB channels to edit them together.
- Rainbow contains the actual sixteen colours from FastLED's `CRGBPalette16(Rainbow_gp)`. It is fixed RGB data: its wave controls are hidden and disabled, with a fixed-palette notice. It has no fitted cosine coefficients.
- **Find a new palette** opens an editable cosine palette; **Reset** opens the original cosine coefficients as Custom. Classic, Ocean, Candlelight and Frosted Night are hidden from the picker but remain canonical recipes for existing saved or imported documents.
- Inspect the cyclic gradient, all sixteen swatches, RGB sample curves, animated 35-LED strip and illustrative noise field. Click a swatch to copy its hex value. Pause animation for comparison; reduced-motion preferences are respected.
- Browser storage restores both cosine and fixed documents. Existing custom names, colours, deliberately imported palettes and hidden or removed presets retain their data. Only exact legacy saved selections of the earlier retired cosine presets migrate to Fir & Brass (Vibrant).

## Export to LED-Segments

Choose **C++** to copy or download a named `LEDSegments::Palette` containing a `CRGBPalette16`.
Include the exported header from your display specification and use the named palette in its palette selection.
Generation happens in the browser: the colour data is 48 precomputed RGB bytes, with no cosine calculation per pixel. Exported headers use `#pragma once` and C++17 `inline const` to share one named palette across translation units.

Choose **JSON** to save and reload either supported document type:

- `type: "cosine"`: name, coefficients and generated entries. This retains PolarShader's cosine-palette format; imports validate coefficients and recompute the entries.
- `type: "fixed"`: name and exactly sixteen integer RGB triples in `entries`, with no coefficients. Imports preserve all 48 bytes and use the read-only coefficient view. Custom fixed palettes receive a generic fixed-RGB notice rather than being labelled Rainbow.

Both types export the same ready-to-use C++ palette shape. Imports accept these palette documents; complete PolarShader scenes and unrelated raw formats are unsupported.

## Math and preview fidelity

The generator was copied from PolarShader's `web/sketches/composer/palette.js` at commit `f31489c`, retaining its GPL-3.0-or-later license and Pierre Thomain's copyright.
Editable cosine palettes use Inigo Quilez's formula for each RGB channel:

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
These recipes use the same cosine generator. Rainbow is separate fixed data, sampled natively from FastLED 3.10.3 (`FASTLED_VERSION = 3010003`) using `CRGBPalette16(Rainbow_gp)`, exactly as the library's `RAINBOW_PALETTE` is constructed. Its repeated RGB stops are preserved. Firmware consumes baked RGB values and performs no coefficient transformation at runtime.

## Keep firmware and website palettes in sync

`web/palette-studio/model.js` is the canonical coefficient source for both the website and the shared firmware catalog.
The twelve shared palettes comprise Candlelight, Frosted Night and Mulled Wine, three Vibrant Scandinavian palettes and six Traditional Christmas palettes.
Classic and Ocean also remain canonical web recipes. Classic, Ocean, Candlelight and Frosted Night are hidden from the active picker; their stored or imported documents open as Custom with editable coefficients. The generated 12-palette firmware header and its 576 RGB bytes are unchanged by this picker update. Rainbow stays the existing library palette and is not added to that generated header.

The visible IDs and scene weights in `APP_PRESETS`/`APP_PRESET_IDS` mirror
`LED-Segments-Specs/src/lightbox/config/LightboxPaletteConfig.h`. When the app's
active pool or probabilities change, update that metadata and its tests here.
The canonical `PRESETS` recipes and generated catalog can contain additional
palettes used by other app modes; hiding one is distinct from deleting its recipe.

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
clipping, fractional frequencies, coefficient validation, fixed RGB validation and byte preservation, both JSON formats, storage restoration, C++ escaping, the active app pool/weights, and cyclic FastLED sampling.

## GitHub Pages

The `Publish Palette Studio` workflow runs the web tests and shared firmware freshness/parity checks, then publishes the five runtime files whenever the studio, palette generator, generated header or workflow changes on `master`.
It can also be run manually from GitHub Actions. GitHub Pages uses the Actions publishing source; the site lives at
<https://pthomain.github.io/LED-Segments/>. Tests, package metadata and repository source files are not included in the deployed artifact.
