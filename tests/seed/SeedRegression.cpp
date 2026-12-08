// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pierre Thomain
#include "engine/utils/seed/SeedGenerator.h"
#include "Arduino.h"
#include "RngProbe.h"
#include <array>
#include <cassert>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

// The only FastLED storage supplied by the test. Its real inline functions
// perform every set/add operation and no PRNG algorithm is copied here.
uint16_t rand16seed = 0;

namespace {
std::vector<std::pair<uint8_t,uint8_t>> modes;
std::vector<uint8_t> sampledPins;
std::array<int,16> samples{};
size_t consumed = 0;
std::vector<uint16_t> setValues, addValues;
std::vector<unsigned long> arduinoSeeds;

// ADC high bits vary deliberately; only these samples' low bits form A5C3.
constexpr std::array<int,16> a5c3{701,600,511,2,4,777,42,899,91,93,76,88,100,102,105,107};
constexpr std::array<int,16> lowPrefix{0,0,0,0,0,0,0,0,1,1,0,0,0,0,1,1};
constexpr std::array<int,16> bit15{1,0,0,0,0,0,0,0,1,1,0,0,0,0,1,1};
constexpr std::array<int,16> second9e7b{1,0,0,1,1,1,1,0,0,1,1,1,1,0,1,1};
constexpr std::array<uint8_t,16> threePinOrder{3,8,11,3,8,11,3,8,11,3,8,11,3,8,11,3};
constexpr std::array<uint8_t,16> twoPinOrder{3,8,3,8,3,8,3,8,3,8,3,8,3,8,3,8};

void prepare(const std::array<int,16> &values) {
    samples = values;
    consumed = 0;
    sampledPins.clear();
}

void checkFirst(const std::array<int,16> &values, uint16_t expected,
                unsigned long expectedArduino) {
    rand16seed = 0x1357;
    prepare(values);
    LEDSegments::addEntropy({3,8,11});
    assert(rand16seed == expected);
    assert(setValues == std::vector<uint16_t>{expected} && addValues.empty());
    assert(arduinoSeeds == std::vector<unsigned long>{expectedArduino});
    assert((modes == std::vector<std::pair<uint8_t,uint8_t>>{{3,INPUT},{8,INPUT},{11,INPUT}}));
    assert(consumed == 16 && sampledPins == std::vector<uint8_t>(threePinOrder.begin(),threePinOrder.end()));
}
} // namespace

void pinMode(uint8_t pin, uint8_t mode) {
    assert(sampledPins.empty()); // Configure every initial pin before reading.
    modes.emplace_back(pin,mode);
}

int analogRead(uint8_t pin) {
    assert(modes.size() == 3 && consumed < samples.size());
    sampledPins.push_back(pin);
    return samples[consumed++];
}

void randomSeed(unsigned long seed) {
    assert(consumed == 16);
    arduinoSeeds.push_back(seed);
}

namespace seed_test {
void record_set_seed(uint16_t seed) {
    assert(consumed == 16);
    setValues.push_back(seed);
    ::random16_set_seed(seed);
}
void record_add_entropy(uint16_t entropy) {
    assert(consumed == 16);
    addValues.push_back(entropy);
    ::random16_add_entropy(entropy);
}
} // namespace seed_test

int main(int argc, char **argv) {
    assert(argc == 2);
    const std::string testCase = argv[1];
    if (testCase == "initial") checkFirst(a5c3,0xA5C3,0xA5C4);
    else if (testCase == "low-prefix") checkFirst(lowPrefix,0x00C3,0x00C4);
    else if (testCase == "bit15") checkFirst(bit15,0x80C3,0x80C4);
    else if (testCase == "zero") checkFirst({},0,1);
    else if (testCase == "ffff") {
        std::array<int,16> ones; ones.fill(1023);
        checkFirst(ones,0xFFFF,65536);
    } else if (testCase == "subsequent") {
        checkFirst(a5c3,0xA5C3,0xA5C4);
        prepare(second9e7b);
        LEDSegments::addEntropy({3,8});
        assert(rand16seed == 0x443E); // A5C3 + 9E7B modulo 65536.
        assert(setValues == std::vector<uint16_t>{0xA5C3});
        assert(addValues == std::vector<uint16_t>{0x9E7B});
        assert(arduinoSeeds == std::vector<unsigned long>{0xA5C4});
        assert(modes.size() == 3 && consumed == 16);
        assert(sampledPins == std::vector<uint8_t>(twoPinOrder.begin(),twoPinOrder.end()));
    } else if (testCase == "empty") {
        rand16seed = 0x55AA;
        LEDSegments::addEntropy({});
        assert(rand16seed == 0x55AA && consumed == 0);
        assert(modes.empty() && sampledPins.empty() && setValues.empty()
               && addValues.empty() && arduinoSeeds.empty());
        // The empty call must not advance the production function's seedSet.
        checkFirst(a5c3,0xA5C3,0xA5C4);
        LEDSegments::addEntropy({});
        assert(rand16seed == 0xA5C3 && consumed == 16 && modes.size() == 3);
        assert(sampledPins.size() == 16 && setValues.size() == 1 && addValues.empty());
        assert(arduinoSeeds == std::vector<unsigned long>{0xA5C4});
        // A later empty call must not reset initialization either.
        prepare(second9e7b);
        LEDSegments::addEntropy({3,8});
        assert(rand16seed == 0x443E && setValues.size() == 1 && modes.size() == 3);
        assert(addValues == std::vector<uint16_t>{0x9E7B});
        assert(arduinoSeeds == std::vector<unsigned long>{0xA5C4});
    } else {
        std::cerr << "Unknown seed test case: " << testCase << '\n';
        return 2;
    }
    std::cout << "PASS: seed " << testCase << '\n';
}
