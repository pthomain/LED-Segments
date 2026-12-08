# Seed generator regression checks

Run with an installed FastLED source directory:

    python3 tests/seed/run.py --fastled-src /path/to/FastLED/src --sanitize

The runner compiles the actual SeedGenerator.cpp and FastLED random8.h. It
downloads nothing, builds in a temporary directory, and never opens a device.
Arduino ADC, pin-mode and randomSeed calls are recorded by a small host stub.
The FastLED call probe delegates to the real set/add functions and records only
their call sites; the test supplies their external rand16seed storage.

Each case starts a separate process, preserving the production function's
static initialization semantics without a reset API. Checks cover all 16 ADC
bits (A5C3), streams differing only in their first eight bits including bit 15,
round-robin samples over all initial pins, and first-call pin setup. A later
9E7B sample adds the full word modulo 65536 without resetting Arduino's PRNG.
Empty inputs before and after initialization perform no ADC, pin or PRNG calls
and do not advance initialization. Arduino first seeds map 0 to 1 and 0xFFFF to 65536.

ASan and UBSan apply to all compiled code. LeakSanitizer is disabled on macOS,
where unsupported; no sanitizer checks are suppressed for FastLED arithmetic.
