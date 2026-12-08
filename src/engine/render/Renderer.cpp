//  SPDX-License-Identifier: GPL-3.0-or-later
//  Copyright (C) 2023 Pierre Thomain

/*
 * This file is part of LED Segments.
 *
 * LED Segments is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * LED Segments is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with LED Segments. If not, see <https://www.gnu.org/licenses/>.
 */

#include "Renderer.h"
#include "engine/utils/Blending.h"
#include "engine/utils/Interpolation.h"
#include "engine/utils/Utils.h"
#include <memory>

namespace LEDSegments {

namespace {

fract16 frameProgress(float frameIndex, float durationInFrames) {
    if (durationInFrames <= 1 || frameIndex >= durationInFrames - 1) return 65535;
    return static_cast<fract16>(frameIndex * 65535.0f / (durationInFrames - 1));
}

} // namespace

Renderer::Renderer(
    const std::shared_ptr<DisplaySpec> &displaySpec,
    CRGB *outputArray
) : displaySpec(displaySpec),
    outputArray(outputArray),
    segmentArray(std::make_unique<CRGB[]>(displaySpec->maxSegmentSize())),
    segmentArray8(std::make_unique<uint8_t[]>(displaySpec->maxSegmentSize())),
    pendingOutputArray(std::make_unique<CRGB[]>(displaySpec->nbLeds())) {
    // Initialize arrays to zero
    std::fill_n(segmentArray.get(), displaySpec->maxSegmentSize(), CRGB::Black);
    std::fill_n(segmentArray8.get(), displaySpec->maxSegmentSize(), 0);
    std::fill_n(pendingOutputArray.get(), displaySpec->nbLeds(), CRGB::Black);
}

template
void Renderer::applyEffectOrTransition(
    const std::shared_ptr<Renderable<CRGB> > &renderable,
    CRGB *segmentArray,
    CRGB *outputArray,
    std::function<CRGB(uint16_t ledIndex, CRGB existing, CRGB toBeMixed)> mix,
    fract16 progress
) const;

template
void Renderer::applyEffectOrTransition(
    const std::shared_ptr<Renderable<uint8_t> > &renderable,
    uint8_t *segmentArray,
    CRGB *outputArray,
    std::function<CRGB(uint16_t ledIndex, CRGB existing, uint8_t toBeMixed)> mix,
    fract16 progress
) const;

template<typename C>
void Renderer::applyEffectOrTransition(
    const std::shared_ptr<Renderable<C> > &renderable,
    C *segmentArray,
    CRGB *outputArray,
    std::function<CRGB(uint16_t ledIndex, CRGB existing, C toBeMixed)> mix,
    fract16 progress
) const {
    auto context = renderable->context;
    auto layoutId = context.layoutId;
    auto mirror = context.mirror;

    auto nbSegments = displaySpec->nbSegments(layoutId);

    for (auto segmentIndex = 0; segmentIndex < nbSegments; segmentIndex++) {
        auto segmentSize = displaySpec->segmentSize(layoutId, segmentIndex);
        if (segmentSize == 0) {
            // Disabled or empty segments are valid in partial layouts.
            continue;
        }

        uint16_t mirrorSize = getMirrorSize(mirror, segmentSize);

        renderable->fillArray(
            segmentArray,
            mirrorSize,
            segmentIndex,
            progress
        );

        applyMirror(renderable, mirror, segmentArray, segmentSize);

        for (uint16_t pixelIndex = 0; pixelIndex < segmentSize; pixelIndex++) {
            displaySpec->mapLeds(
                layoutId,
                segmentIndex,
                pixelIndex,
                progress,
                [&](uint16_t ledIndex) {
                    if (ledIndex < displaySpec->nbLeds()) {
                        outputArray[ledIndex] = mix(ledIndex, outputArray[ledIndex], segmentArray[pixelIndex]);
                    } else {
                        #ifdef DEBUG
                        Serial.print("Invalid LED index: ");
                        Serial.println(ledIndex);
                        #endif
                    }
                }
            );
        }
    }
}


bool Renderer::validateRenderables(
    const std::shared_ptr<Renderable<CRGB> > &effect,
    const std::shared_ptr<Renderable<CRGB> > &overlay,
    const std::shared_ptr<Renderable<uint8_t> > &transition
) {
    return effect && overlay && transition
           && effect->renderableOperation() == RenderableOperation::EFFECT
           && (
               overlay->renderableOperation() == RenderableOperation::OVERLAY_SOURCE
               || overlay->renderableOperation() == RenderableOperation::OVERLAY_SCREEN
               || overlay->renderableOperation() == RenderableOperation::OVERLAY_MULTIPLY
               || overlay->renderableOperation() == RenderableOperation::OVERLAY_INVERT
           )
           && transition->renderableOperation() == RenderableOperation::TRANSITION;
}

void Renderer::changeEffect(
    const std::shared_ptr<Renderable<CRGB> > &effect,
    const std::shared_ptr<Renderable<CRGB> > &overlay,
    const std::shared_ptr<Renderable<uint8_t> > &transition
) {
    if (!validateRenderables(effect, overlay, transition)) return;

    if (!validateRenderables(this->effect, this->overlay, this->transition)
        || transition->context.durationInFrames == 0) {
        this->effect = effect;
        this->overlay = overlay;
        this->transition = transition;
        effectFrameIndex = 0;
        transitionStep = 0;
        transitionDurationInFrames = 0;
        pendingEffect.reset();
        pendingOverlay.reset();
        pendingTransition.reset();
    } else {
        transitionDurationInFrames = static_cast<float>(transition->context.durationInFrames);
        transitionStep = transitionDurationInFrames;
        pendingEffectFrameIndex = 0;

        this->pendingEffect = effect;
        this->pendingOverlay = overlay;
        this->pendingTransition = transition;
    }
}

void Renderer::render() {
    if (!validateRenderables(effect, overlay, transition)) {
        #ifdef DEBUG
        Serial.println("Could not render");
        #endif
        return;
    }

    const bool isTransitioning = transitionStep > 0;
    const fract16 pendingEffectProgress = isTransitioning
        ? frameProgress(pendingEffectFrameIndex, pendingEffect->context.durationInFrames)
        : 0;
    fract16 effectProgress = frameProgress(effectFrameIndex, effect->context.durationInFrames);

    // Keep repeating geometry aligned while fading between palette colours.
    if (isTransitioning
        && effect->synchronizeProgressDuringTransition()
        && pendingEffect->synchronizeProgressDuringTransition()
        && effect->context.layoutId == pendingEffect->context.layoutId
        && effect->context.mirror == pendingEffect->context.mirror) {
        effectProgress = pendingEffectProgress;
    }

    //Render main effect in outputArray
    effectFrameIndex++;

    flattenEffectAndOverlay(
        effect,
        overlay,
        effectProgress,
        outputArray
    );

    //Return if no transition is running
    if (!isTransitioning) return;

    //Render pending effect in pendingOutputArray if transition is running
    pendingEffectFrameIndex++;

    flattenEffectAndOverlay(
        pendingEffect,
        pendingOverlay,
        pendingEffectProgress,
        pendingOutputArray.get()
    );

    //Render transition in transitionOutputArray
    const fract16 transitionPercent = frameProgress(
        transitionDurationInFrames - transitionStep,
        transitionDurationInFrames
    );
    const float smoothedProgress = Interpolation::easeInOutQuad(transitionPercent / 65535.0f);
    const fract16 smoothedTransition = static_cast<fract16>(smoothedProgress * 65535.0f);

    applyEffectOrTransition<uint8_t>(
        pendingTransition,
        segmentArray8.get(),
        outputArray,
        [&](uint16_t ledIndex, CRGB _, uint8_t toBeMixed) {
            return blend(
                outputArray[ledIndex],
                pendingOutputArray.get()[ledIndex],
                toBeMixed
            );
        },
        smoothedTransition
    );

    transitionStep--;

    if (transitionStep <= 0) {
        effect = std::move(pendingEffect);
        overlay = std::move(pendingOverlay);
        transition = std::move(pendingTransition);
        effectFrameIndex = pendingEffectFrameIndex;
        pendingEffectFrameIndex = 0;
    }
}

void Renderer::flattenEffectAndOverlay(
    const std::shared_ptr<Renderable<CRGB> > &effect,
    const std::shared_ptr<Renderable<CRGB> > &overlay,
    fract16 progress,
    CRGB *effectOutputArray
) const {
    // Partial layouts leave some physical LEDs unmapped; start every scene buffer black.
    std::fill_n(effectOutputArray, displaySpec->nbLeds(), CRGB::Black);

    applyEffectOrTransition<CRGB>(
        effect,
        segmentArray.get(),
        effectOutputArray,
        [](uint16_t, CRGB, CRGB toBeMixed) { return toBeMixed; },
        progress
    );

    applyEffectOrTransition<CRGB>(
        overlay,
        segmentArray.get(),
        effectOutputArray,
        [&](uint16_t, CRGB existing, CRGB toBeMixed) {
            return mix(
                existing,
                toBeMixed,
                overlay->renderableOperation()
            );
        },
        progress
    );
}

} // namespace LEDSegments
