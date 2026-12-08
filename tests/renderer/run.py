#!/usr/bin/env python3
"""Compile and execute the real renderer with installed FastLED host sources."""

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
                        help="FastLED 3.10.x src directory (or FASTLED_SRC)")
    parser.add_argument("--sanitize", action="store_true", help="Enable AddressSanitizer and UBSan")
    args = parser.parse_args()
    if not args.fastled_src:
        parser.error("set FASTLED_SRC or pass --fastled-src; dependencies are never downloaded")
    fastled = Path(args.fastled_src).resolve()
    for required in (fastled / "FastLED.h", fastled / "fl/fill.cpp", repo / "src/engine/render/Renderer.cpp"):
        if not required.is_file():
            parser.error(f"missing source file: {required}")

    engine = repo / "src"
    flags = ["-std=c++17", "-O1", "-g", "-ffunction-sections", "-fdata-sections",
             "-DFASTLED_STUB_IMPL", "-include", str(test_dir / "host_shim.h"),
             "-I", str(engine), "-I", str(test_dir),
             "-I", str(fastled / "platforms/stub"), "-I", str(fastled)]
    if args.sanitize:
        flags += ["-fsanitize=address,undefined", "-fno-omit-frame-pointer"]
    cxx = os.environ.get("CXX", "clang++")
    sources = [test_dir / "RendererRegression.cpp",
               engine / "effects/linear/ping/PingEffect.cpp",
               engine / "effects/linear/gradient/GradientEffect.cpp",
               engine / "effects/linear/noise/NoiseEffect.cpp",
               engine / "effects/none/NoEffect.cpp", engine / "transitions/none/NoTransition.cpp",
               engine / "engine/displayspec/config/LayoutConfig.cpp",
               engine / "overlays/none/NoOverlay.cpp", engine / "transitions/fade/FadeTransition.cpp",
               engine / "engine/render/Renderer.cpp", engine / "engine/render/renderable/Renderable.cpp",
               engine / "engine/mirror/Mirror.cpp", engine / "engine/utils/Blending.cpp",
               fastled / "fl/colorutils.cpp", fastled / "colorpalettes.cpp",
               fastled / "hsv2rgb.cpp", fastled / "lib8tion.cpp", fastled / "noise.cpp"]
    with tempfile.TemporaryDirectory(prefix="led-renderer-test-") as temp:
        build = Path(temp)
        fill_object = build / "fastled-fill.o"
        fill_flags = ["-fno-sanitize=shift-base"] if args.sanitize else []
        commands = [
            [cxx, *flags, *fill_flags, "-c", str(fastled / "fl/fill.cpp"), "-o", str(fill_object)],
            [cxx, *flags, *map(str, sources), str(fill_object),
             "-Wl,-dead_strip" if platform.system() == "Darwin" else "-Wl,--gc-sections",
             "-o", str(build / "renderer-regression")],
        ]
        for command in commands:
            result = subprocess.run(command, capture_output=True, text=True)
            if result.returncode:
                print(result.stdout + result.stderr)
                raise SystemExit(result.returncode)
        env = dict(os.environ)
        if args.sanitize:
            env.setdefault("UBSAN_OPTIONS", "halt_on_error=1")
            if platform.system() == "Darwin":
                env.setdefault("ASAN_OPTIONS", "detect_leaks=0")
        subprocess.run([str(build / "renderer-regression")], env=env, check=True)


if __name__ == "__main__":
    main()
