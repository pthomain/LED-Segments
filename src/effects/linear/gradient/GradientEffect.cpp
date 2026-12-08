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

#include "GradientEffect.h"
#include "engine/utils/Weights.h"

namespace LEDSegments {

const uint8_t GradientEffect::PARAM_COLOUR_START;
const uint8_t GradientEffect::PARAM_DENSITY_VARIATION;

static const GradientEffectFactory factoryInstance;
RenderableFactoryRef<CRGB> GradientEffect::factory = &factoryInstance;

void GradientEffect::fillSegmentArray(
    CRGB *segmentArray,
    uint16_t segmentSize,
    uint16_t segmentIndex,
    fract16 progress,
    unsigned long timeInMillis
) {
    if (segmentSize == 0) return;

    const auto phase = static_cast<uint8_t>((static_cast<uint32_t>(progress) * 255 + 32767) / 65535);
    const auto progressOffset = static_cast<uint8_t>(colourStart + phase);
    const float increment = max(1.0f, 255.0f / static_cast<float>(segmentSize) + variation8);

    for (uint16_t pixelIndex = 0; pixelIndex < segmentSize; pixelIndex++) {
        // Wrap in integer space: converting an out-of-range float to uint8_t is undefined.
        const auto paletteIndex = static_cast<uint8_t>(
            static_cast<uint32_t>(progressOffset + pixelIndex * increment)
        );
        segmentArray[pixelIndex] = ColorFromPalette(context.palette.palette, paletteIndex);
    }
}

} // namespace LEDSegments
