// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

// Load the real implementation before intercepting production call sites.
#include "lib8tion/random8.h"

namespace seed_test {
void record_set_seed(uint16_t seed);
void record_add_entropy(uint16_t entropy);
}

#ifdef SEED_TEST_PROBE
#define random16_set_seed ::seed_test::record_set_seed
#define random16_add_entropy ::seed_test::record_add_entropy
#endif
