#!/usr/bin/env python3
"""Compile the actual seed generator with installed FastLED and deterministic ADC input."""
import argparse
import os
from pathlib import Path
import platform
import subprocess
import tempfile


def main():
    test_dir = Path(__file__).resolve().parent
    repo = test_dir.parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fastled-src", default=os.environ.get("FASTLED_SRC"),
                        help="Installed FastLED src directory (or FASTLED_SRC)")
    parser.add_argument("--sanitize", action="store_true")
    args = parser.parse_args()
    if not args.fastled_src:
        parser.error("set FASTLED_SRC or pass --fastled-src; dependencies are never downloaded")
    fastled = Path(args.fastled_src).resolve()
    source = repo / "src/engine/utils/seed/SeedGenerator.cpp"
    for path in (source, fastled / "lib8tion/random8.h"):
        if not path.is_file():
            parser.error(f"missing source file: {path}")
    flags = ["-std=c++17", "-O1", "-g", "-I", str(test_dir),
             "-I", str(repo / "src"), "-I", str(fastled)]
    if args.sanitize:
        flags += ["-fsanitize=address,undefined", "-fno-omit-frame-pointer"]
    cxx = os.environ.get("CXX", "clang++")
    with tempfile.TemporaryDirectory(prefix="led-seed-test-") as temp:
        build = Path(temp)
        object_file = build / "seed.o"
        binary = build / "seed-regression"
        subprocess.run([cxx, *flags, "-DSEED_TEST_PROBE", "-include", str(test_dir / "RngProbe.h"),
                        "-c", str(source), "-o", str(object_file)], check=True)
        subprocess.run([cxx, *flags, str(test_dir / "SeedRegression.cpp"), str(object_file),
                        "-o", str(binary)], check=True)
        env = dict(os.environ)
        if args.sanitize:
            env.setdefault("UBSAN_OPTIONS", "halt_on_error=1")
            if platform.system() == "Darwin":
                env.setdefault("ASAN_OPTIONS", "detect_leaks=0")
        # Fresh processes isolate the real function's static seedSet flag.
        for case in ("initial", "low-prefix", "bit15", "subsequent", "empty", "zero", "ffff"):
            subprocess.run([str(binary), case], env=env, check=True)


if __name__ == "__main__":
    main()
