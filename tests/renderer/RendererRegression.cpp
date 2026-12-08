// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

#include "RendererFixtureSpec.h"
#include "effects/linear/gradient/GradientEffect.h"
#include "effects/linear/noise/NoiseEffect.h"
#include "effects/linear/ping/PingEffect.h"
#include "engine/render/Renderer.h"
#include "overlays/none/NoOverlay.h"
#include "transitions/fade/FadeTransition.h"
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <memory>
#include <tuple>
#include <vector>

using namespace LEDSegments;

static uint32_t clockMillis = 0;
extern "C" uint32_t millis() { return clockMillis; }

// Keep fixture geometry while explicitly exercising the base palette policy.
class DefaultPaletteSpec : public RendererFixtureSpec {
public:
    const Palette &randomPalette() const override { return DisplaySpec::randomPalette(); }
};

static bool samePalette(const CRGBPalette16 &actual, const CRGBPalette16 &expected) {
    for (uint8_t index = 0; index < 16; ++index) {
        if (actual[index] != expected[index]) return false;
    }
    return true;
}

static void customPaletteOverrideAndBasePolicy(const RendererFixtureSpec &spec) {
    const CRGBPalette16 forest(ForestColors_p);
    const CRGBPalette16 clouds(CloudColors_p);
    const DisplaySpec &dispatch = spec;
    const Palette *forestReference = nullptr;
    const Palette *cloudsReference = nullptr;
    random16_set_seed(1234);
    for (unsigned selection = 0; selection < 1024; ++selection) {
        const auto &palette = dispatch.randomPalette();
        if (palette.name == "Forest") {
            assert(samePalette(palette.palette, forest));
            if (forestReference) assert(forestReference == &palette);
            forestReference = &palette;
        } else {
            assert(palette.name == "Clouds" && samePalette(palette.palette, clouds));
            if (cloudsReference) assert(cloudsReference == &palette);
            cloudsReference = &palette;
        }
        assert(!samePalette(palette.palette, RAINBOW_PALETTE.palette));
        for (const auto &globalPalette : PALETTES) assert(!samePalette(palette.palette, globalPalette.palette));
    }
    assert(forestReference && cloudsReference && forestReference != cloudsReference);
    // Earlier returned references must remain valid after further selections.
    assert(forestReference->name == "Forest" && samePalette(forestReference->palette, forest));
    assert(cloudsReference->name == "Clouds" && samePalette(cloudsReference->palette, clouds));

    assert(RAINBOW_PALETTE.name == "Rainbow" && PALETTES.size() == 3);
    assert(PALETTES[0].name == "Red-Green" && PALETTES[1].name == "Green-Blue" && PALETTES[2].name == "Blue-Red");
    DefaultPaletteSpec defaultSpec;
    std::array<bool, 4> defaultChoices{};
    random16_set_seed(5678);
    for (unsigned selection = 0; selection < 1024; ++selection) {
        const auto &palette = defaultSpec.randomPalette();
        if (palette.name == RAINBOW_PALETTE.name) {
            assert(samePalette(palette.palette, RAINBOW_PALETTE.palette));
            defaultChoices[0] = true;
        } else {
            bool matched = false;
            for (size_t index = 0; index < PALETTES.size(); ++index) {
                if (palette.name == PALETTES[index].name) {
                    assert(samePalette(palette.palette, PALETTES[index].palette));
                    defaultChoices[index + 1] = true;
                    matched = true;
                }
            }
            assert(matched);
        }
    }
    for (const auto seen : defaultChoices) assert(seen);
}

static RenderableContext context(uint16_t duration, CRGB colour = CRGB::White) {
    PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
    return RenderableContext(41, 6, duration, FIXTURE_SEGMENTS,
        Palette(CRGBPalette16(colour), "Regression"), Mirror::NONE,
        {{PingEffect::PARAM_COLOUR_START, 0}}, mapper);
}

// Test fixture records the actual progress delivered by Renderer. It deliberately
// keeps the default independent-phase policy, unlike the real PingEffect.
class ProbeEffect : public Effect<ProbeEffect> {
    CRGB colour;
public:
    std::vector<fract16> receivedProgress;
    ProbeEffect(const RenderableContext &ctx, CRGB colour): Effect(ctx), colour(colour) {}
    void fillSegmentArray(CRGB *pixels, uint16_t size, uint16_t segment,
                          fract16 progress, unsigned long) override {
        if (segment == 0) receivedProgress.push_back(progress);
        std::fill_n(pixels, size, colour);
    }
    static constexpr const char *name() { return "ProbeEffect"; }
};

// Distinct mask proves Renderer uses the incoming scene's chosen transition.
class IncomingMask : public Transition<IncomingMask> {
public:
    explicit IncomingMask(const RenderableContext &ctx): Transition(ctx) {}
    void fillSegmentArray(uint8_t *pixels, uint16_t size, uint16_t,
                          fract16, unsigned long) override {
        std::fill_n(pixels, size, uint8_t{255});
    }
    static constexpr const char *name() { return "IncomingMask"; }
};

// Small, deliberately non-contiguous fixture: independent of the still-unset
// larger fixture geometry. These IDs belong only to this test registry.
class SparseSceneSpec : public DisplaySpec {
public:
    static constexpr uint16_t ALL = FIXTURE_SEGMENTS;
    static constexpr uint16_t SUBSET = FIXTURE_FANOUT;
    inline static constexpr std::array<uint16_t, 4> subset = {1, 4, 8, 10};

    explicit SparseSceneSpec(const LayoutConfig &config): DisplaySpec(config) {}
    uint16_t nbLeds() const override { return 12; }
    uint16_t nbSegments(uint16_t layout) const override {
        return layout == ALL || layout == SUBSET ? 1 : 0;
    }
    uint16_t segmentSize(uint16_t layout, uint16_t segment) const override {
        if (segment != 0) return 0;
        return layout == ALL ? 12 : layout == SUBSET ? subset.size() : 0;
    }
    void mapLeds(uint16_t layout, uint16_t segment, uint16_t pixel, fract16,
                 const std::function<void(uint16_t)> &mapped) const override {
        if (pixel >= segmentSize(layout, segment)) return;
        mapped(layout == ALL ? pixel : subset[pixel]);
    }
};

static RenderableContext sparseContext(uint16_t layout, uint16_t duration) {
    PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
    return RenderableContext(12, 1, duration, layout,
        Palette(CRGBPalette16(CRGB::White), "Sparse regression"), Mirror::NONE, {}, mapper);
}

static void physicalSceneBuffersClearUnmappedPixels(const RendererFixtureSpec &source) {
    auto spec = std::make_shared<SparseSceneSpec>(source.config);
    std::array<CRGB, 12> output{};
    Renderer renderer(spec, output.data());
    const std::array<uint16_t, 4> layouts = {
        SparseSceneSpec::ALL, SparseSceneSpec::SUBSET, SparseSceneSpec::ALL, SparseSceneSpec::SUBSET
    };
    const std::array<CRGB, 4> colours = {CRGB::Red, CRGB::Green, CRGB::Blue, CRGB::White};
    // The second sparse scene reuses a pending buffer previously filled by a
    // whole scene, exposing stale pixels in either the active or pending buffer.
    for (uint32_t frame = 0; frame < 1200; ++frame) {
        clockMillis = frame * 1000 / 30;
        const auto scene = frame / 300;
        const auto relative = frame % 300;
        if (relative == 0) {
            renderer.changeEffect(std::make_shared<ProbeEffect>(sparseContext(layouts[scene], 300), colours[scene]),
                std::make_shared<NoOverlay>(sparseContext(layouts[scene], 300)),
                std::make_shared<FadeTransition>(sparseContext(SparseSceneSpec::ALL, 30)));
        }
        renderer.render();
        if (scene == 0 || relative >= 30) {
            for (uint16_t pixel = 0; pixel < output.size(); ++pixel) {
                const bool selected = layouts[scene] == SparseSceneSpec::ALL
                    || std::find(SparseSceneSpec::subset.begin(), SparseSceneSpec::subset.end(), pixel)
                        != SparseSceneSpec::subset.end();
                assert(output[pixel] == (selected ? colours[scene] : CRGB::Black));
            }
        }
    }
}

static void addPingScene(Renderer &renderer, CRGB colour) {
    renderer.changeEffect(std::make_shared<PingEffect>(context(300, colour)),
        std::make_shared<NoOverlay>(context(300)),
        std::make_shared<FadeTransition>(context(30)));
}

static void fixtureLayoutsAndMapping(const std::shared_ptr<RendererFixtureSpec> &spec) {
    constexpr std::array<uint16_t, 6> starts = {0, 35, 71, 107, 145, 185};
    constexpr std::array<uint16_t, 6> lengths = {35, 36, 36, 38, 40, 41};
    assert(spec->nbLeds() == 226 && spec->maxSegmentSize() == 41);
    assert(spec->config.layoutIds.size() == 4);
    assert(spec->config.layoutIds.count(FIXTURE_SEGMENTS) == 1);
    assert(spec->config.layoutIds.count(FIXTURE_FANOUT) == 1);
    assert(spec->config.layoutIds.count(FIXTURE_ENDS) == 1);
    assert(spec->config.layoutIds.count(FIXTURE_WINDOWS) == 1);
    assert(FIXTURE_SEGMENTS == 0 && FIXTURE_FANOUT == 1);
    assert(FIXTURE_ENDS == 2 && FIXTURE_WINDOWS == 3);
    assert(spec->nbSegments(FIXTURE_SEGMENTS) == 6);
    assert(spec->nbSegments(FIXTURE_FANOUT) == 1);
    assert(spec->segmentSize(FIXTURE_FANOUT, 0) == 6);

    const auto onlyLayout = [](const WeightedLayouts &layouts, uint16_t expected) {
        assert(layouts.size() == 1 && layouts.front().first == expected && layouts.front().second > 0);
    };
    auto selector = makeFixtureLayoutSelector();
    onlyLayout(selector(RenderableType::OVERLAY), FIXTURE_ENDS);
    onlyLayout(selector(RenderableType::TRANSITION), FIXTURE_SEGMENTS);
    for (unsigned scene = 0; scene < 6; ++scene) {
        const uint16_t expected = scene % 2 == 0 ? FIXTURE_ENDS : FIXTURE_WINDOWS;
        onlyLayout(selector(RenderableType::EFFECT), expected);
        onlyLayout(selector(RenderableType::TRANSITION), FIXTURE_SEGMENTS);
        onlyLayout(selector(RenderableType::OVERLAY), expected);
        onlyLayout(selector(RenderableType::OVERLAY), expected);
    }
    assert(fixtureEffectSelector(FIXTURE_SEGMENTS).first.empty());
    assert(fixtureEffectSelector(FIXTURE_FANOUT).first.empty());
    for (const auto layout : {FIXTURE_ENDS, FIXTURE_WINDOWS}) {
        const auto effects = fixtureEffectSelector(layout).first;
        assert(effects.size() == 1 && effects.front().first == GradientEffect::factory && effects.front().second > 0);
    }

    for (const fract16 progress : {fract16{0}, fract16{32768}, fract16{65535}}) {
        std::array<unsigned, 226> individualVisits{}, depthVisits{};
        for (uint16_t frame = 0; frame < lengths.size(); ++frame) {
            assert(spec->segmentSize(FIXTURE_SEGMENTS, frame) == lengths[frame]);
            for (uint16_t pixel = 0; pixel < lengths[frame]; ++pixel) {
                unsigned mapped = 0;
                spec->mapLeds(FIXTURE_SEGMENTS, frame, pixel, progress, [&](uint16_t led) {
                    assert(led == starts[frame] + pixel);
                    assert(led < individualVisits.size());
                    ++individualVisits[led];
                    ++mapped;
                });
                assert(mapped == 1);
            }
            unsigned mapped = 0;
            spec->mapLeds(FIXTURE_FANOUT, 0, frame, progress, [&](uint16_t led) {
                assert(led >= starts[frame] && led < starts[frame] + lengths[frame]);
                ++depthVisits[led];
                ++mapped;
            });
            assert(mapped == lengths[frame]);
        }
        for (const auto visits : individualVisits) assert(visits == 1);
        for (const auto visits : depthVisits) assert(visits == 1);
    }

    const auto unmapped = [&](uint16_t layout, uint16_t segment, uint16_t pixel) {
        unsigned calls = 0;
        spec->mapLeds(layout, segment, pixel, 0, [&](uint16_t) { ++calls; });
        assert(calls == 0);
    };
    assert(spec->nbSegments(65535) == 0);
    assert(spec->segmentSize(65535, 0) == 0);
    assert(spec->segmentSize(FIXTURE_SEGMENTS, 6) == 0);
    assert(spec->segmentSize(FIXTURE_FANOUT, 1) == 0);
    unmapped(65535, 0, 0);
    unmapped(65535, 65535, 65535);
    unmapped(FIXTURE_SEGMENTS, 6, 0);
    unmapped(FIXTURE_SEGMENTS, 65535, 0);
    for (uint16_t frame = 0; frame < lengths.size(); ++frame) {
        unmapped(FIXTURE_SEGMENTS, frame, lengths[frame]);
        unmapped(FIXTURE_SEGMENTS, frame, 65535);
    }
    unmapped(FIXTURE_FANOUT, 1, 0);
    unmapped(FIXTURE_FANOUT, 65535, 0);
    unmapped(FIXTURE_FANOUT, 0, 6);
    unmapped(FIXTURE_FANOUT, 0, 65535);
}

static std::array<std::vector<uint16_t>, 5> expectedGroundPixels() {
    // Independent expectations for the frozen fixture prefix/suffix inputs.
    // The full first row retains native order; physical loop1 is omitted.
    return {{
        {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
         18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34},
        {71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82,
         98, 99, 100, 101, 102, 103, 104, 105, 106},
        {107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
         135, 136, 137, 138, 139, 140, 141, 142, 143, 144},
        {145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157,
         174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184},
        {185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196,
         215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225}
    }};
}

static void groundLayoutMapping(const std::shared_ptr<RendererFixtureSpec> &spec) {
    const auto expected = expectedGroundPixels();
    constexpr std::array<uint16_t, 5> sizes = {35, 21, 21, 24, 23};
    assert(spec->nbSegments(FIXTURE_ENDS) == 5);
    for (const fract16 progress : {fract16{0}, fract16{32768}, fract16{65535}}) {
        std::array<unsigned, 226> visits{};
        std::array<bool, 226> selected{};
        unsigned total = 0;
        for (uint16_t frame = 0; frame < expected.size(); ++frame) {
            assert(spec->segmentSize(FIXTURE_ENDS, frame) == sizes[frame]);
            assert(expected[frame].size() == sizes[frame]);
            for (uint16_t pixel = 0; pixel < expected[frame].size(); ++pixel) {
                unsigned calls = 0;
                spec->mapLeds(FIXTURE_ENDS, frame, pixel, progress, [&](uint16_t led) {
                    assert(led == expected[frame][pixel] && led < visits.size());
                    ++visits[led];
                    selected[led] = true;
                    ++calls;
                    ++total;
                });
                assert(calls == 1);
            }
            unsigned invalidCalls = 0;
            for (const uint16_t pixel : {sizes[frame], uint16_t{65535}}) {
                spec->mapLeds(FIXTURE_ENDS, frame, pixel, progress,
                    [&](uint16_t) { ++invalidCalls; });
            }
            assert(invalidCalls == 0);
        }
        assert(total == 124);
        for (uint16_t led = 0; led < visits.size(); ++led) assert(visits[led] == (selected[led] ? 1u : 0u));
    }
    for (const uint16_t frame : {uint16_t{5}, uint16_t{65535}}) {
        assert(spec->segmentSize(FIXTURE_ENDS, frame) == 0);
        unsigned calls = 0;
        spec->mapLeds(FIXTURE_ENDS, frame, 0, 0, [&](uint16_t) { ++calls; });
        assert(calls == 0);
    }
}

static std::array<std::vector<uint16_t>, 5> expectedSkyPixels() {
    return {{
        {13, 14, 15, 16, 17, 18, 19, 20, 21, 22},
        {86, 87, 88, 89, 90, 91, 92, 93, 94, 95},
        {122, 123, 124, 125, 126, 127, 128, 129, 130, 131},
        {161, 162, 163, 164, 165, 166, 167, 168, 169, 170},
        {201, 202, 203, 204, 205, 206, 207, 208, 209, 210}
    }};
}

static void skyLayoutMapping(const std::shared_ptr<RendererFixtureSpec> &spec) {
    const auto expected = expectedSkyPixels();
    assert(FIXTURE_WINDOW_LENGTH == 10 && spec->nbSegments(FIXTURE_WINDOWS) == 5);
    for (const fract16 progress : {fract16{0}, fract16{32768}, fract16{65535}}) {
        std::array<unsigned, 226> visits{};
        unsigned total = 0;
        for (uint16_t frame = 0; frame < expected.size(); ++frame) {
            assert(spec->segmentSize(FIXTURE_WINDOWS, frame) == 10);
            for (uint16_t pixel = 0; pixel < 10; ++pixel) {
                unsigned calls = 0;
                spec->mapLeds(FIXTURE_WINDOWS, frame, pixel, progress, [&](uint16_t led) {
                    assert(led == expected[frame][pixel] && led < visits.size());
                    assert(++visits[led] == 1);
                    ++calls;
                    ++total;
                });
                assert(calls == 1);
            }
            unsigned invalid = 0;
            for (const uint16_t pixel : {uint16_t{10}, uint16_t{65535}}) {
                spec->mapLeds(FIXTURE_WINDOWS, frame, pixel, progress, [&](uint16_t) { ++invalid; });
            }
            assert(invalid == 0);
        }
        assert(total == 50);
    }
    for (const uint16_t frame : {uint16_t{5}, uint16_t{65535}}) {
        assert(spec->segmentSize(FIXTURE_WINDOWS, frame) == 0);
        unsigned calls = 0;
        spec->mapLeds(FIXTURE_WINDOWS, frame, 0, 0, [&](uint16_t) { ++calls; });
        assert(calls == 0);
    }
}

static void strictSceneAlternationAndIndependence() {
    RendererFixtureSpec first, second;
    const auto checkScene = [](const RendererFixtureSpec &spec, uint16_t expected) {
        const auto [effectLayout, effect, effectMirror] = spec.config.randomEffect();
        const auto [transitionLayout, transition, transitionMirror] = spec.config.randomTransition();
        const auto [overlayLayout, overlay, overlayMirror] = spec.config.randomOverlay();
        assert(effectLayout == expected && overlayLayout == expected);
        assert(transitionLayout == FIXTURE_SEGMENTS);
        assert(effect == GradientEffect::factory && transition == FadeTransition::factory && overlay == NoOverlay::factory);
        assert(effectMirror == Mirror::NONE && transitionMirror == Mirror::NONE && overlayMirror == Mirror::NONE);
        assert(std::get<0>(spec.config.randomOverlay()) == expected);
        assert(std::get<0>(spec.config.randomTransition()) == FIXTURE_SEGMENTS);
    };
    assert(std::get<0>(first.config.randomOverlay()) == FIXTURE_ENDS);
    assert(std::get<0>(first.config.randomTransition()) == FIXTURE_SEGMENTS);
    checkScene(first, FIXTURE_ENDS);
    checkScene(first, FIXTURE_WINDOWS);
    checkScene(second, FIXTURE_ENDS);
    checkScene(first, FIXTURE_ENDS);
    checkScene(second, FIXTURE_WINDOWS);
    for (unsigned scene = 0; scene < 12; ++scene) {
        checkScene(first, scene % 2 == 0 ? FIXTURE_WINDOWS : FIXTURE_ENDS);
        checkScene(second, scene % 2 == 0 ? FIXTURE_ENDS : FIXTURE_WINDOWS);
    }
}

static void alternatingGradientScenes() {
    auto spec = std::make_shared<RendererFixtureSpec>();
    std::array<CRGB, 226> output{};
    Renderer renderer(spec, output.data());
    std::array<bool, 226> selected{}, previous{};
    for (uint32_t frame = 0; frame < 1200; ++frame) {
        clockMillis = frame * 1000 / 30;
        const auto scene = frame / 300;
        const auto relative = frame % 300;
        if (relative == 0) {
            previous = selected;
            selected.fill(false);
            const auto &palette = spec->randomPalette();
            const auto [effectLayout, effectFactory, effectMirror] = spec->config.randomEffect();
            const auto [transitionLayout, transitionFactory, transitionMirror] = spec->config.randomTransition();
            const auto [overlayLayout, overlayFactory, overlayMirror] = spec->config.randomOverlay();
            assert(effectLayout == (scene % 2 == 0 ? FIXTURE_ENDS : FIXTURE_WINDOWS));
            assert(overlayLayout == effectLayout && transitionLayout == FIXTURE_SEGMENTS);
            const auto expected = effectLayout == FIXTURE_ENDS ? expectedGroundPixels() : expectedSkyPixels();
            for (const auto &pixels : expected) for (const auto led : pixels) selected[led] = true;

            PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
            const auto makeContext = [&](uint16_t layout, uint16_t duration, const Palette &colours,
                                         Mirror mirror, const Params &parameters) {
                return RenderableContext(spec->maxSegmentSize(), spec->nbSegments(layout), duration, layout,
                    colours, mirror, parameters, mapper);
            };
            auto effectParams = spec->config.params(RenderableType::EFFECT, effectFactory->id, effectLayout, effectMirror);
            if (effectParams.empty()) effectParams = effectFactory->params();
            auto overlayParams = spec->config.params(RenderableType::OVERLAY, overlayFactory->id, overlayLayout, overlayMirror);
            if (overlayParams.empty()) overlayParams = overlayFactory->params();
            auto transitionParams = spec->config.params(RenderableType::TRANSITION, transitionFactory->id, transitionLayout, transitionMirror);
            if (transitionParams.empty()) transitionParams = transitionFactory->params();
            renderer.changeEffect(effectFactory->create(makeContext(effectLayout, 300, palette, effectMirror, effectParams)),
                overlayFactory->create(makeContext(overlayLayout, 300, NO_PALETTE, overlayMirror, overlayParams)),
                transitionFactory->create(makeContext(transitionLayout, 30, NO_PALETTE, transitionMirror, transitionParams)));
        }
        renderer.render();
        unsigned lit = 0;
        for (uint16_t led = 0; led < output.size(); ++led) {
            if (scene == 0 || relative >= 30) {
                assert((output[led] != CRGB::Black) == selected[led]);
            } else if (!selected[led] && !previous[led]) {
                assert(output[led] == CRGB::Black);
            }
            if (output[led] != CRGB::Black) ++lit;
        }
        if (scene == 0 || relative >= 30) assert(lit == (scene % 2 == 0 ? 124u : 50u));
    }
}

class ClockProbeNoise : public NoiseEffect {
public:
    std::vector<unsigned long> elapsed;
    explicit ClockProbeNoise(const RenderableContext &ctx): NoiseEffect(ctx) {}
    void fillSegmentArray(CRGB *pixels, uint16_t size, uint16_t segment, fract16 progress,
                          unsigned long time) override {
        if (segment == 0) elapsed.push_back(time);
        NoiseEffect::fillSegmentArray(pixels, size, segment, progress, time);
    }
};

static RenderableContext groundNoiseContext(const RendererFixtureSpec &spec, const Palette &palette) {
    PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
    return RenderableContext(spec.maxSegmentSize(), spec.nbSegments(FIXTURE_ENDS), 300, FIXTURE_ENDS, palette,
        Mirror::NONE, {{NoiseEffect::PARAM_NOISE_SCALE, 50}, {NoiseEffect::PARAM_SPEED_DIVIDER, 30}}, mapper);
}

static void noiseGroundScenes(const std::shared_ptr<RendererFixtureSpec> &spec) {
    const auto expected = expectedGroundPixels();
    std::array<bool, 226> selected{};
    for (const auto &frame : expected) for (const auto led : frame) selected[led] = true;
    const CRGB guard(11, 22, 33);
    std::array<CRGB, 228> storage{};
    storage.front() = storage.back() = guard;
    auto *output = storage.data() + 1;
    Renderer renderer(spec, output);
    std::shared_ptr<ClockProbeNoise> current;
    for (uint32_t renderFrame = 0; renderFrame < 900; ++renderFrame) {
        clockMillis = renderFrame * 1000 / 30;
        if (renderFrame % 300 == 0) {
            const auto ctx = groundNoiseContext(*spec, spec->randomPalette());
            current = std::make_shared<ClockProbeNoise>(ctx);
            renderer.changeEffect(current, std::make_shared<NoOverlay>(ctx),
                std::make_shared<FadeTransition>(context(30)));
        }
        renderer.render();
        assert(storage.front() == guard && storage.back() == guard);
        unsigned lit = 0;
        for (uint16_t led = 0; led < selected.size(); ++led) {
            assert((output[led] != CRGB::Black) == selected[led]);
            if (selected[led]) ++lit;
        }
        assert(lit == 124);
        for (const auto &frame : expected) {
            if (frame.empty()) continue;
            for (const auto led : frame) assert(output[led] == output[frame.front()]);
        }
        if (renderFrame % 300 == 299) {
            assert(!current->elapsed.empty() && current->elapsed.back() >= 9000);
        }
    }
}

static RenderableContext depthContext(const RendererFixtureSpec &spec, uint16_t duration, CRGB colour) {
    PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
    return RenderableContext(spec.maxSegmentSize(), spec.nbSegments(FIXTURE_FANOUT),
        duration, FIXTURE_FANOUT, Palette(CRGBPalette16(colour), "Depth regression"),
        Mirror::NONE, {{PingEffect::PARAM_COLOUR_START, 0}}, mapper);
}

static void wholeFramePingAcrossSceneChanges(const std::shared_ptr<RendererFixtureSpec> &spec) {
    constexpr std::array<uint16_t, 6> starts = {0, 35, 71, 107, 145, 185};
    constexpr std::array<uint16_t, 6> lengths = {35, 36, 36, 38, 40, 41};
    std::array<CRGB, 226> output{};
    Renderer renderer(spec, output.data());
    const std::array<CRGB, 3> colours = {CRGB::White, CRGB::Red, CRGB::Blue};
    uint16_t previous = 0;
    std::array<bool, 6> visited{};
    for (uint32_t renderFrame = 0; renderFrame < 900; ++renderFrame) {
        clockMillis = renderFrame * 1000 / 30;
        if (renderFrame % 300 == 0) {
            renderer.changeEffect(std::make_shared<PingEffect>(depthContext(*spec, 300, colours[renderFrame / 300])),
                std::make_shared<NoOverlay>(depthContext(*spec, 300, CRGB::White)),
                std::make_shared<FadeTransition>(context(30)));
        }
        renderer.render();
        unsigned selectedFrames = 0;
        uint16_t selected = 0;
        for (uint16_t frame = 0; frame < lengths.size(); ++frame) {
            const auto colour = output[starts[frame]];
            for (uint16_t pixel = 0; pixel < lengths[frame]; ++pixel) {
                assert(output[starts[frame] + pixel] == colour);
            }
            if (colour != CRGB::Black) {
                ++selectedFrames;
                selected = frame;
                visited[frame] = true;
            }
        }
        assert(selectedFrames == 1);
        const auto relative = renderFrame % 300;
        if (relative == 0 || relative == 299) assert(selected == 0);
        if (relative == 30 || relative == 270) assert(selected == 1);
        if (relative == 60 || relative == 240) assert(selected == 2);
        if (relative == 90 || relative == 210) assert(selected == 3);
        if (relative == 120 || relative == 180) assert(selected == 4);
        if (relative == 149 || relative == 150) assert(selected == 5);
        assert(selected <= previous + 1 && previous <= selected + 1);
        if (relative > 0 && relative < 150) assert(selected >= previous);
        if (relative > 150) assert(selected <= previous);
        previous = selected;
    }
    for (const auto seen : visited) assert(seen);
}

static RenderableContext gradientContext(const RendererFixtureSpec &spec, uint8_t colourStart,
                                        uint16_t densityVariation) {
    PolarCoordsMapper mapper = [](uint16_t) { return PolarCoords{}; };
    return RenderableContext(spec.maxSegmentSize(), spec.nbSegments(FIXTURE_FANOUT),
        300, FIXTURE_FANOUT,
        Palette(CRGBPalette16(CRGB::Red, CRGB::Green, CRGB::Blue, CRGB::White), "Gradient regression"),
        Mirror::NONE, {{GradientEffect::PARAM_COLOUR_START, colourStart},
                       {GradientEffect::PARAM_DENSITY_VARIATION, densityVariation}}, mapper);
}

static void gradientFixedPointAndPaletteWrapping(const std::shared_ptr<RendererFixtureSpec> &spec) {
    const auto ctx = gradientContext(*spec, 0, 0);
    GradientEffect gradient(ctx);
    std::array<CRGB, 6> pixels{};
    // Independent phase landmarks catch treating fract16 as a unit float.
    const std::array<std::pair<fract16, uint8_t>, 5> phaseCases = {{
        {0, 0}, {16384, 64}, {32768, 128}, {49152, 191}, {65535, 255}
    }};
    for (const auto &item : phaseCases) {
        gradient.fillSegmentArray(pixels.data(), pixels.size(), 0, item.first, 0);
        assert(pixels.front() == ColorFromPalette(ctx.palette.palette, item.second));
    }

    const auto expectIndices = [&](uint16_t variation, uint16_t seed,
                                   const std::array<uint8_t, 6> &indices) {
        const auto caseCtx = gradientContext(*spec, 100, variation);
        random16_set_seed(seed);
        GradientEffect sample(caseCtx);
        sample.fillSegmentArray(pixels.data(), pixels.size(), 0, 0, 0);
        for (size_t index = 0; index < pixels.size(); ++index) {
            if (pixels[index] != ColorFromPalette(caseCtx.palette.palette, indices[index])) {
                std::cerr << "Gradient density " << variation << ", seed " << seed
                          << ", pixel " << index << ": expected palette index "
                          << unsigned(indices[index]) << '\n';
            }
            assert(pixels[index] == ColorFromPalette(caseCtx.palette.palette, indices[index]));
        }
    };
    // Hardcoded palette landmarks exercise fractional spacing and wrapping.
    expectIndices(0, 0, {100, 142, 185, 227, 14, 56});
    // Fixed FastLED seeds give negative and positive density offsets. Negative
    // offsets must stay signed; very low increments clamp to one palette step.
    expectIndices(84, 0, {100, 125, 151, 176, 202, 227});
    expectIndices(255, 0, {100, 101, 102, 103, 104, 105});
    expectIndices(255, 13, {100, 6, 169, 75, 238, 144});
    expectIndices(65535, 13, {100, 6, 169, 75, 238, 144});

    // These combinations exceed a byte before palette-index wrapping. UBSan
    // catches conversion through an out-of-range float, and sentinels catch writes.
    const CRGB guard(11, 22, 33);
    for (const uint16_t variation : {uint16_t{0}, uint16_t{84}, uint16_t{255}, uint16_t{65535}}) {
        const auto wrapCtx = gradientContext(*spec, 100, variation);
        GradientEffect wrapping(wrapCtx);
        for (const uint16_t size : {uint16_t{0}, uint16_t{1}, uint16_t{6}, uint16_t{35}, uint16_t{41}}) {
            std::vector<CRGB> storage(static_cast<size_t>(size) + 2, CRGB::Black);
            storage.front() = storage.back() = guard;
            for (const fract16 progress : {fract16{0}, fract16{32768}, fract16{65535}}) {
                wrapping.fillSegmentArray(storage.data() + 1, size, 0, progress, UINT32_MAX);
                assert(storage.front() == guard && storage.back() == guard);
                for (uint16_t pixel = 0; pixel < size; ++pixel) assert(storage[pixel + 1] != CRGB::Black);
            }
        }
    }
}

static void gradientDepthAcrossSceneChanges(const std::shared_ptr<RendererFixtureSpec> &spec) {
    constexpr std::array<uint16_t, 6> starts = {0, 35, 71, 107, 145, 185};
    constexpr std::array<uint16_t, 6> lengths = {35, 36, 36, 38, 40, 41};
    const CRGB guard(11, 22, 33);
    std::array<CRGB, 228> storage{};
    storage.front() = storage.back() = guard;
    auto *output = storage.data() + 1;
    Renderer renderer(spec, output);
    std::vector<CRGB> observedColours;
    unsigned variedDepthFrames = 0;
    for (uint32_t renderFrame = 0; renderFrame < 900; ++renderFrame) {
        clockMillis = renderFrame * 1000 / 30;
        if (renderFrame % 300 == 0) {
            const auto scene = renderFrame / 300;
            const auto ctx = gradientContext(*spec, scene == 0 ? 0 : scene == 1 ? 47 : 193,
                                             scene == 0 ? 0 : scene == 1 ? 20 : 84);
            renderer.changeEffect(std::make_shared<GradientEffect>(ctx),
                std::make_shared<NoOverlay>(depthContext(*spec, 300, CRGB::White)),
                std::make_shared<FadeTransition>(context(30)));
        }
        renderer.render();
        assert(storage.front() == guard && storage.back() == guard);
        bool differentDepthColours = false;
        for (uint16_t frame = 0; frame < lengths.size(); ++frame) {
            const auto colour = output[starts[frame]];
            assert(colour != CRGB::Black);
            for (uint16_t pixel = 0; pixel < lengths[frame]; ++pixel) {
                assert(output[starts[frame] + pixel] == colour);
            }
            differentDepthColours |= colour != output[0];
        }
        if (differentDepthColours) ++variedDepthFrames;
        if (std::find(observedColours.begin(), observedColours.end(), output[0]) == observedColours.end()) {
            observedColours.push_back(output[0]);
        }
    }
    assert(variedDepthFrames > 0 && observedColours.size() > 5);
}

static void pingAcrossSceneChanges(const std::shared_ptr<RendererFixtureSpec> &spec) {
    // Independent expectations from the measured wiring table.
    constexpr std::array<uint16_t, 6> starts = {0, 35, 71, 107, 145, 185};
    constexpr std::array<uint16_t, 6> lengths = {35, 36, 36, 38, 40, 41};
    assert(spec->nbLeds() == 226 && spec->nbSegments(FIXTURE_SEGMENTS) == 6);
    assert(spec->minEffectDurationsInSecs == 10 && spec->maxEffectDurationsInSecs == 10);
    assert(spec->transitionDurationInMillis == 1000 && spec->fps == 30);
    std::array<CRGB, 226> output{};
    Renderer renderer(spec, output.data());
    std::array<uint16_t, 6> previous{};
    const std::array<CRGB, 3> colours = {CRGB::White, CRGB::Red, CRGB::Blue};

    // Three complete scenes include both the first and subsequent crossfades.
    for (uint32_t frame = 0; frame < 900; ++frame) {
        clockMillis = frame * 1000 / 30;
        if (frame % 300 == 0) addPingScene(renderer, colours[frame / 300]);
        renderer.render();
        const auto relativeFrame = frame % 300;
        for (uint16_t group = 0; group < lengths.size(); ++group) {
            assert(spec->segmentSize(FIXTURE_SEGMENTS, group) == lengths[group]);
            unsigned lit = 0;
            uint16_t position = 0;
            for (uint16_t pixel = 0; pixel < lengths[group]; ++pixel) {
                if (output[starts[group] + pixel] != CRGB::Black) {
                    ++lit;
                    position = pixel;
                }
            }
            if (lit != 1) {
                std::cerr << "Frame " << frame << ", group " << group
                          << ": expected one dot, got " << lit << '\n';
            }
            assert(lit == 1);
            // Scene endpoints return home; near-halfway frame samples reach the
            // far endpoint even though they never sample exactly progress32768.
            if (relativeFrame == 0 || relativeFrame == 299) assert(position == 0);
            if (relativeFrame == 149 || relativeFrame == 150) assert(position == lengths[group] - 1);
            assert(position <= previous[group] + 1 && previous[group] <= position + 1);
            if (relativeFrame > 0 && relativeFrame < 150) assert(position >= previous[group]);
            if (relativeFrame > 150) assert(position <= previous[group]);
            previous[group] = position;
        }
    }
}

static void independentEffectsKeepTheirPhase(const std::shared_ptr<RendererFixtureSpec> &spec) {
    std::array<CRGB, 226> output{};
    Renderer renderer(spec, output.data());
    auto active = std::make_shared<ProbeEffect>(context(300), CRGB::Red);
    assert(!active->synchronizeProgressDuringTransition());
    renderer.changeEffect(active, std::make_shared<NoOverlay>(context(300)),
        std::make_shared<FadeTransition>(context(30)));
    for (uint32_t frame = 0; frame < 300; ++frame) {
        clockMillis = frame * 1000 / 30;
        renderer.render();
    }
    assert(active->receivedProgress.front() == 0 && active->receivedProgress.back() == 65535);
    auto incoming = std::make_shared<ProbeEffect>(context(300), CRGB::Blue);
    renderer.changeEffect(incoming, std::make_shared<NoOverlay>(context(300)),
        std::make_shared<FadeTransition>(context(30)));
    renderer.render();
    assert(active->receivedProgress.back() == 65535);
    assert(incoming->receivedProgress.back() == 0);
    renderer.render();
    assert(active->receivedProgress.back() == 65535);
    assert(incoming->receivedProgress.back() > 0 && incoming->receivedProgress.back() < 1000);
}

static void fadeAlphaIsMonotonic() {
    FadeTransition fade(context(30));
    std::array<uint8_t, 4> pixels = {42, 0, 0, 42};
    uint8_t previous = 0;
    for (uint32_t progress = 0; progress <= 65535; ++progress) {
        fade.fillSegmentArray(pixels.data() + 1, 2, 0, static_cast<fract16>(progress), 0);
        assert(pixels.front() == 42 && pixels.back() == 42);
        assert(pixels[1] == pixels[2] && pixels[1] >= previous);
        if (progress == 0) assert(pixels[1] == 0);
        if (progress == 16384) assert(pixels[1] == 64);
        if (progress == 32768) assert(pixels[1] == 128);
        if (progress == 65535) assert(pixels[1] == 255);
        previous = pixels[1];
    }
}

static void shortTransitionsAndIncomingChoice(const std::shared_ptr<RendererFixtureSpec> &spec) {
    for (uint16_t fadeFrames : {uint16_t{0}, uint16_t{1}}) {
        std::array<CRGB, 226> output{};
        Renderer renderer(spec, output.data());
        renderer.changeEffect(std::make_shared<ProbeEffect>(context(300), CRGB::Red),
            std::make_shared<NoOverlay>(context(300)), std::make_shared<FadeTransition>(context(30)));
        renderer.render();
        renderer.changeEffect(std::make_shared<ProbeEffect>(context(300), CRGB::Blue),
            std::make_shared<NoOverlay>(context(300)), std::make_shared<FadeTransition>(context(fadeFrames)));
        renderer.render();
        for (const auto &pixel : output) assert(pixel.r == 0 && pixel.g == 0 && pixel.b == 255);
    }

    std::array<CRGB, 226> output{};
    Renderer renderer(spec, output.data());
    renderer.changeEffect(std::make_shared<ProbeEffect>(context(300), CRGB::Red),
        std::make_shared<NoOverlay>(context(300)), std::make_shared<FadeTransition>(context(30)));
    renderer.render();
    renderer.changeEffect(std::make_shared<ProbeEffect>(context(300), CRGB::Blue),
        std::make_shared<NoOverlay>(context(300)), std::make_shared<IncomingMask>(context(30)));
    renderer.render();
    for (const auto &pixel : output) assert(pixel.r == 0 && pixel.g == 0 && pixel.b == 255);
}

int main() {
    auto spec = std::make_shared<RendererFixtureSpec>();
    customPaletteOverrideAndBasePolicy(*spec);
    fixtureLayoutsAndMapping(spec);
    groundLayoutMapping(spec);
    skyLayoutMapping(spec);
    strictSceneAlternationAndIndependence();
    alternatingGradientScenes();
    pingAcrossSceneChanges(spec);
    wholeFramePingAcrossSceneChanges(spec);
    gradientFixedPointAndPaletteWrapping(spec);
    gradientDepthAcrossSceneChanges(spec);
    independentEffectsKeepTheirPhase(spec);
    fadeAlphaIsMonotonic();
    shortTransitionsAndIncomingChoice(spec);
    physicalSceneBuffersClearUnmappedPixels(*spec);
    noiseGroundScenes(spec);
    std::cout << "PASS: local fixture custom Forest/Clouds palette contents and lifetimes; base palette policy preserved; "
                 "four local fixture layouts; independent alternating partial layouts; exact 124/50-LED mapping; "
                 "900 per-LED plus 900 whole-frame renderer frames through fades; depth 0 to 5 to 0; "
                 "Gradient phase/wrapping and 900 depth-gradient frames; "
                 "full/subset scene-buffer clearing; "
                 "900 explicit ground-Noise frames with excluded frame2/upper LEDs black and running clock; "
                 "fixed scene endpoints; independent effect phases; monotonic Fade alpha; "
                 "zero/one-frame fades; incoming transition choice.\n";
}
