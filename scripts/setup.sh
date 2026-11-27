#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
uv sync --project backend --python 3.12 --group package --locked
npm ci
