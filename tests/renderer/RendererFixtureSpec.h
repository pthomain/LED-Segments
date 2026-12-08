// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
#pragma once

#include "engine/displayspec/DisplaySpec.h"
#include "effects/linear/gradient/GradientEffect.h"
#include "overlays/none/NoOverlay.h"
#include "transitions/fade/FadeTransition.h"
#include <array>

// Frozen test inputs, independent of any companion application's wiring/policy.
enum FixtureLayout : uint16_t {
    FIXTURE_SEGMENTS,
    FIXTURE_FANOUT,
    FIXTURE_ENDS,
    FIXTURE_WINDOWS
};
inline constexpr uint16_t FIXTURE_WINDOW_LENGTH = 10;
inline constexpr std::array<uint16_t,6> fixtureLoopLengths{35,36,36,38,40,41};
struct FixtureEnds { uint16_t loop, prefix, suffix; };
inline constexpr std::array<FixtureEnds,5> fixtureEnds{{
    {0,35,0}, {2,12,9}, {3,11,10}, {4,13,11}, {5,12,11}
}};
struct FixtureWindow { uint16_t loop, first; };
inline constexpr std::array<FixtureWindow,5> fixtureWindows{{
    {0,13}, {2,15}, {3,15}, {4,16}, {5,16}
}};

// Each config gets its own sequence. Only effect selection advances it.
inline LEDSegments::LayoutSelector makeFixtureLayoutSelector() {
    return [next=uint16_t(FIXTURE_ENDS), current=uint16_t(FIXTURE_ENDS)]
        (LEDSegments::RenderableType type) mutable -> LEDSegments::WeightedLayouts {
        if (type==LEDSegments::RenderableType::TRANSITION) return {{FIXTURE_SEGMENTS,1}};
        if (type==LEDSegments::RenderableType::EFFECT) {
            current=next;
            next=current==FIXTURE_ENDS ? FIXTURE_WINDOWS : FIXTURE_ENDS;
        }
        return {{current,1}};
    };
}

inline LEDSegments::RenderablesAndMirrors<CRGB> fixtureEffectSelector(uint16_t layout) {
    using namespace LEDSegments;
    if (layout==FIXTURE_ENDS || layout==FIXTURE_WINDOWS) {
        return {just(GradientEffect::factory),noMirrors<CRGB>};
    }
    return {{},noMirrors<CRGB>};
}

inline LEDSegments::LayoutConfig makeFixtureConfig() {
    using namespace LEDSegments;
    return LayoutConfig(
        {FIXTURE_SEGMENTS,FIXTURE_FANOUT,FIXTURE_ENDS,FIXTURE_WINDOWS},
        {{FIXTURE_SEGMENTS,"Segments"},{FIXTURE_FANOUT,"Fan-out"},
         {FIXTURE_ENDS,"Prefix/suffix"},{FIXTURE_WINDOWS,"Windows"}},
        makeFixtureLayoutSelector(),fixtureEffectSelector,
        [](uint16_t) -> RenderablesAndMirrors<CRGB> { return {just(NoOverlay::factory),noMirrors<CRGB>}; },
        [](uint16_t) -> RenderablesAndMirrors<uint8_t> { return {just(FadeTransition::factory),noMirrors<uint8_t>}; },
        [](RenderableType,TypeInfo::ID,uint16_t,Mirror) -> Params { return {}; });
}

class RendererFixtureSpec : public LEDSegments::DisplaySpec {
    static uint16_t loopStart(uint16_t loop) {
        uint16_t start=0;
        for (uint16_t index=0; index<loop; ++index) start+=fixtureLoopLengths[index];
        return start;
    }
public:
    RendererFixtureSpec(): DisplaySpec(makeFixtureConfig(),10,10,10,1000) {}

    const LEDSegments::Palette &randomPalette() const override {
        static const std::array<LEDSegments::Palette,2> palettes{{
            {CRGBPalette16(ForestColors_p),"Forest"}, {CRGBPalette16(CloudColors_p),"Clouds"}
        }};
        return palettes[random8(uint8_t(palettes.size()))];
    }

    uint16_t nbLeds() const override { return 226; }
    uint16_t nbSegments(uint16_t layout) const override {
        switch (layout) {
            case FIXTURE_SEGMENTS: return fixtureLoopLengths.size();
            case FIXTURE_FANOUT: return 1;
            case FIXTURE_ENDS: return fixtureEnds.size();
            case FIXTURE_WINDOWS: return fixtureWindows.size();
            default: return 0;
        }
    }
    uint16_t segmentSize(uint16_t layout,uint16_t segment) const override {
        if (segment>=nbSegments(layout)) return 0;
        switch (layout) {
            case FIXTURE_SEGMENTS: return fixtureLoopLengths[segment];
            case FIXTURE_FANOUT: return fixtureLoopLengths.size();
            case FIXTURE_ENDS: return fixtureEnds[segment].prefix+fixtureEnds[segment].suffix;
            case FIXTURE_WINDOWS: return FIXTURE_WINDOW_LENGTH;
            default: return 0;
        }
    }
    void mapLeds(uint16_t layout,uint16_t segment,uint16_t pixel,fract16,
                 const std::function<void(uint16_t)> &mapped) const override {
        if (pixel>=segmentSize(layout,segment)) return;
        if (layout==FIXTURE_FANOUT) {
            const auto start=loopStart(pixel);
            for (uint16_t led=0; led<fixtureLoopLengths[pixel]; ++led) mapped(start+led);
            return;
        }
        uint16_t loop=segment, position=pixel;
        if (layout==FIXTURE_ENDS) {
            const auto &row=fixtureEnds[segment];
            loop=row.loop;
            if (pixel>=row.prefix) position=fixtureLoopLengths[loop]-row.suffix+pixel-row.prefix;
        } else if (layout==FIXTURE_WINDOWS) {
            loop=fixtureWindows[segment].loop;
            position=fixtureWindows[segment].first+pixel;
        }
        mapped(loopStart(loop)+position);
    }
};
