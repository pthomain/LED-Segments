// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once
#include <cstdint>

inline constexpr uint8_t INPUT = 0;
void pinMode(uint8_t pin, uint8_t mode);
int analogRead(uint8_t pin);
void randomSeed(unsigned long seed);
