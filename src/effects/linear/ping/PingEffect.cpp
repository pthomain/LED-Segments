// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain

#include "PingEffect.h"
#include <algorithm>

namespace LEDSegments {

static const PingEffectFactory factoryInstance;
RenderableFactoryRef<CRGB> PingEffect::factory = &factoryInstance;

void PingEffect::fillSegmentArray(
    CRGB *segmentArray,
    uint16_t segmentSize,
    uint16_t segmentIndex,
    fract16 progress,
    unsigned long /* timeElapsedInMillis */
) {
    if (segmentSize == 0) {
        return;
    }

    std::fill_n(segmentArray, segmentSize, CRGB::Black);

    uint16_t position = 0;
    if (segmentSize > 1) {
        const uint32_t lastPixel = segmentSize - 1;
        // Every segment reaches its last LED at 50% progress, regardless of length.
        // The second half of the scene returns the dot to its first LED.
        if (progress <= 32768) {
            position = static_cast<uint16_t>((static_cast<uint32_t>(progress) * lastPixel + 16384) / 32768);
        } else {
            position = static_cast<uint16_t>(((65535u - progress) * lastPixel + 16383) / 32767);
        }
    }

    // Spread the segment colours across the scene's palette.
    const auto paletteOffset = static_cast<uint8_t>(
        (static_cast<uint32_t>(segmentIndex) * 256) / max(uint16_t{1}, context.nbSegments)
    );
    segmentArray[position] = ColorFromPalette(context.palette.palette, colourStart + paletteOffset);
}

} // namespace LEDSegments
