#!/bin/sh
# Copies the OpenInn engine (https://github.com/sirmmo/openinn) into vendor/openinn/: the engine
# compiled to WebAssembly (openinn.wasm), its JavaScript wrapper (engine.js), its licence; and
# notes the version and commit in vendor/openinn/VERSION.
#   sh tools/vendor-openinn.sh [path to an openinn checkout]   (default: ../openinn, or $OPENINN)
# It builds the WebAssembly with that checkout's cargo profile `wasm` (Rust with the
# wasm32-unknown-unknown target). Spezieria changes nothing in vendor/: change the engine there,
# and copy it again.
set -e
cd "$(dirname "$0")/.."
src=${1:-${OPENINN:-../openinn}}
[ -f "$src/crates/openinn/src/workshop.rs" ] || { echo "no OpenInn checkout (with the workshop) at $src" >&2; exit 1; }
(cd "$src" && cargo build --profile wasm --target wasm32-unknown-unknown -p openinn-web)
dst=vendor/openinn
rm -rf "$dst"
mkdir -p "$dst"
cp "$src/target/wasm32-unknown-unknown/wasm/openinn_web.wasm" "$dst/openinn.wasm"
cp "$src/web/js/engine.js" "$src/LICENSE" "$dst/"
version=$(sed -n 's/^version *= *"\([^"]*\)".*/\1/p' "$src/Cargo.toml" | head -1)
commit=$(git -C "$src" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)
dirty=$(git -C "$src" status --porcelain --untracked-files=no 2>/dev/null | grep -q . && echo " (with uncommitted changes)" || true)
printf 'openinn %s\ncommit %s%s\ncopied %s by tools/vendor-openinn.sh\n' "$version" "$commit" "$dirty" "$(date -u +%Y-%m-%d)" > "$dst/VERSION"
cat "$dst/VERSION"
