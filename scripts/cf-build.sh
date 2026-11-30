#!/usr/bin/env bash
# Build command for Cloudflare Workers Builds.
#
# The Workers Builds image has Node.js but not Deno, and the project has no package.json,
# so `pnpm run build` / `npm run build` fail. This installs a pinned Deno, then runs the
# same build as `deno task build`.
#
# Dashboard → Worker → Settings → Build:
#   Build command:  bash scripts/cf-build.sh
#   Deploy command: npx wrangler deploy
set -euo pipefail

# Keep in sync with DENO_VERSION in the Dockerfile
DENO_VERSION="${DENO_VERSION:-2.9.8}"
DENO_INSTALL="${DENO_INSTALL:-$HOME/.deno}"
DENO_BIN="$DENO_INSTALL/bin/deno"

if [ ! -x "$DENO_BIN" ] || ! "$DENO_BIN" --version | grep -q "deno $DENO_VERSION"; then
    echo "Installing Deno v$DENO_VERSION..."
    mkdir -p "$DENO_INSTALL/bin"
    zip="$(mktemp)"
    curl -fsSL "https://dl.deno.land/release/v${DENO_VERSION}/deno-x86_64-unknown-linux-gnu.zip" -o "$zip"
    if command -v unzip >/dev/null; then
        unzip -o -q "$zip" -d "$DENO_INSTALL/bin"
    else
        python3 -m zipfile -e "$zip" "$DENO_INSTALL/bin"
    fi
    rm -f "$zip"
    chmod +x "$DENO_BIN"
fi

export PATH="$DENO_INSTALL/bin:$PATH"
deno --version

deno install
deno task build
