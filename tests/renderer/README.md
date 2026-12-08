# Renderer regression checks

These native tests compile the real Renderer, PingEffect, GradientEffect,
NoiseEffect, NoOverlay, FadeTransition, and mirror/blending code. A small local
`RendererFixtureSpec` supplies frozen layout and palette inputs. The suite does
not depend on a companion application, its current configuration, or hardware.
Only Arduino string/min/max adapters and a controlled clock are supplied.

From the library root, using an installed FastLED 3.10.x source tree:

```sh
FASTLED_SRC=/path/to/FastLED/src python3 tests/renderer/run.py --sanitize
```

`--fastled-src /path/to/FastLED/src` is equivalent. Dependencies are never
downloaded. `CXX` selects the compiler (default `clang++`), and build files are
temporary. The library's own source tree is always used.

The fixture has 226 LEDs in six unequal loops (35/36/36/38/40/41) and four
registered layouts: individual loop pixels, whole-loop fan-out, five prefix/suffix
rows, and five ten-pixel windows. These are deterministic test shapes, not a
project's current wiring specification. Independent physical-index expectations
check complete 226-LED coverage of both full layouts, exact 124/50-LED partial
coverage, fan-out, bounds and invalid logical coordinates. The partial shapes
omit physical loop1 without shifting later offsets.

All existing rendering assertions remain: per-LED and whole-loop Ping run through
three 300-frame scenes, including first and later 30-frame fades. Exactly one dot
per loop, or one complete selected loop, must travel to the endpoint and back
without ghost dots. Independent effects retain their own phase. Fade alpha is
monotonic with exact landmarks; zero/one-frame fades and incoming-transition
selection are checked.

Actual LayoutConfig calls exercise alternating partial layouts in effect,
transition, and overlay order. Two independently constructed configs retain
separate sequences; extra overlay/transition calls cannot advance a scene.
A 1200-frame Gradient integration alternates partial shapes across three fades
and requires unmapped pixels to be black after each fade. A separate 12-LED
full/subset fixture checks active and reused pending buffers over four scenes.

Explicit Noise rendering retains its 900-frame uniform-row, bounds, excluded
pixel and elapsed-time checks. Explicit Gradient tests retain fixed-point phase
landmarks, palette wrapping, signed density variation, zero/one-size guards and
sentinels. Another 900-frame Gradient run requires uniform full-loop colours
with variation across depth and time.

The custom fixture palette override demonstrates virtual dispatch, exact
Forest/Clouds contents and stable returned references. A subclass delegates to
DisplaySpec's real base policy and proves Rainbow plus all three bicolour
choices remain available. These policy inputs are owned by the fixture and do
not assert any application's active palette choices.

`--sanitize` enables AddressSanitizer and UBSan for the engine and tests. Known
negative-left-shift code in FastLED's gradient filler is excluded from shift-base
instrumentation only for that third-party source file. Other checks remain
enabled there. LeakSanitizer is disabled on macOS, where unsupported.
