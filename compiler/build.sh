#!/usr/bin/env bash
set -euo pipefail

main=$(git ls-remote --exit-code https://github.com/linebender/vello.git refs/heads/main | cut -f1)
docker build --build-arg "VELLO_MAIN=$main" -t vello-gpu-playground "$(dirname "$0")/base"
