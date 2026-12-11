#!/usr/bin/env bash
# Build the Raspberry Pi (arm64) .deb from an x86_64 dev machine.
#
# Everything here is portable JS except better-sqlite3, which is compiled C and
# must be built for the Pi's architecture -- hence an emulated arm64 container.
#
# Two non-obvious choices:
#  - Debian bookworm, not something newer: the native module links against the
#    build image's glibc/libstdc++, and older links forward. Building on trixie
#    or Ubuntu 24.04 can produce a module Pi OS bookworm cannot load.
#  - clang, not gcc: Electron's V8 headers write `class [[deprecated(..)]]
#    __attribute__((visibility(..))) X`, which bookworm's gcc 12 rejects
#    outright. V8 is clang-first; clang parses it fine.
set -euo pipefail

IMAGE=node:22-bookworm
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# arm64 containers need qemu registered in the kernel's binfmt_misc. That
# registration usually doesn't survive a reboot, so rather than make you rerun a
# setup command, register it here whenever it's missing (idempotent, quick when
# already present). Needs a working Docker; the --privileged container is the
# standard tonistiigi/binfmt installer.
if ! docker run --rm --platform linux/arm64 "$IMAGE" true >/dev/null 2>&1; then
	echo "Registering arm64 emulation (binfmt)…" >&2
	docker run --privileged --rm tonistiigi/binfmt --install arm64 >/dev/null
	if ! docker run --rm --platform linux/arm64 "$IMAGE" true >/dev/null 2>&1; then
		echo "arm64 containers still unavailable after registering binfmt — is Docker running?" >&2
		exit 1
	fi
fi

mkdir -p "$ROOT/dist"

# The repo goes in read-only and is copied inside, so the container's arm64
# node_modules can never clobber the host's x86 ones and break `npm run dev`.
docker run --rm --platform linux/arm64 \
	-v "$ROOT":/src:ro \
	-v "$ROOT/dist":/out \
	-e HOME=/tmp \
	"$IMAGE" bash -c "
set -e
apt-get update -qq >/dev/null && apt-get install -y -qq clang-16 >/dev/null
export CC=clang-16 CXX=clang++-16
mkdir /build
tar -C /src -cf - --exclude=./node_modules --exclude=./dist --exclude=./.git --exclude=./.svelte-kit . | tar -C /build -xf -
cd /build
npm ci --no-audit --no-fund
npm run build
npm run native:electron
npx electron-builder --linux deb --arm64 --publish never
cp dist/*.deb /out/
chown $(id -u):$(id -g) /out/*.deb
"

ls -la "$ROOT"/dist/*.deb
