// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

#ifndef LED_SEGMENTS_PINGEFFECT_H
#define LED_SEGMENTS_PINGEFFECT_H

#include "engine/render/renderable/BaseRenderableFactory.h"
#include "engine/render/renderable/TypedRenderable.h"

namespace LEDSegments {

// One palette-coloured dot per segment: out and back over 0–100% scene progress.
class PingEffect : public Effect<PingEffect> {
    const uint8_t colourStart;

public:
    static constexpr uint8_t PARAM_COLOUR_START = 0;

    explicit PingEffect(const RenderableContext &context): Effect(context),
        colourStart(param(PARAM_COLOUR_START)) {
    }

    void fillSegmentArray(
        CRGB *segmentArray,
        uint16_t segmentSize,
        uint16_t segmentIndex,
        fract16 progress,
        unsigned long timeElapsedInMillis
    ) override;

    bool synchronizeProgressDuringTransition() const override { return true; }

    static constexpr const char *name() { return "PingEffect"; }
    static RenderableFactoryRef<CRGB> factory;
};

class PingEffectFactory : public RenderableFactory<PingEffectFactory, PingEffect, CRGB> {
public:
    static Params declareParams() {
        return {
            {PingEffect::PARAM_COLOUR_START, random8()}
        };
    }
};

} // namespace LEDSegments

#endif // LED_SEGMENTS_PINGEFFECT_H
