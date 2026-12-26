#!/bin/bash
# electron/xl-scan.wasm: genişletilmiş kütüphane tarayıcısı (clang + wasm-ld gerekir)
set -e
cd "$(dirname "$0")/../.."
clang --target=wasm32 -O3 -mbulk-memory -msimd128 -ffreestanding -fno-builtin -nostdlib -Wall \
  -Wl,--no-entry -Wl,-z,stack-size=262144 -Wl,--strip-all -o electron/xl-scan.wasm tools/wasm/xlscan.c
ls -l electron/xl-scan.wasm
