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

#pragma once

#ifndef LED_SEGMENTS_SEEDGENERATOR_H
#define LED_SEGMENTS_SEEDGENERATOR_H

#include <cstdint>
#include <vector>

namespace LEDSegments {

// Sample 16 noise bits from free analog-capable pins. The first non-empty call
// seeds FastLED and Arduino; later calls add entropy to FastLED without resetting
// either sequence. An empty pin list does nothing. Call before constructing
// effects that draw random values, and exclude pins already used by the circuit.
// Seed quality depends on the electrical noise; this is not cryptographic entropy.
void addEntropy(const std::vector<uint8_t> &freePinsForEntropy);

} // namespace LEDSegments

#endif // LED_SEGMENTS_SEEDGENERATOR_H