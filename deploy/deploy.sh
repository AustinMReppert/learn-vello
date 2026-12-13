#!/usr/bin/env bash
# Installed separately from the public checkout. Only the upstream main branch ships.
set -euo pipefail
export GIT_TERMINAL_PROMPT=0
repo=https://github.com/AustinMReppert/learn-vello.git
app=/opt/learn-vello
releases=/opt/learn-vello-releases
cache=/var/cache/learn-vello
exec 9>"$cache/lock"
flock -n 9 || exit 0

head_sha() {
    timeout 25 git ls-remote --exit-code "$repo" refs/heads/main | cut -f1
}

sha=$(head_sha)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
[[ -L "$app" ]]
previous=$(readlink -f "$app")
[[ "$previous" == "$releases/"* ]]
if [[ -f "$app/public/version.txt" && $(cat "$app/public/version.txt") == "$sha" ]]; then
    exit 0
fi
# Back off for ten minutes on a failed commit. A new push bypasses the wait.
if [[ -f "$cache/failed" && $(cat "$cache/failed") == "$sha" ]] &&
   (( $(date +%s) - $(stat -c %Y "$cache/failed") < 600 )); then
    exit 0
fi

switch_to() {
    ln -sfnT "$1" "$releases/current.next"
    mv -Tf "$releases/current.next" "$app"
}

release=$(mktemp -d "$releases/$sha.XXXXXX")
finish() {
    local status=$?
    if (( status != 0 )); then
        echo "$sha" > "$cache/failed"
        if [[ $(readlink -f "$app") == "$release" ]]; then
            echo "Health check failed. Restoring $previous" >&2
            switch_to "$previous"
            docker tag learn-vello-previous vello-gpu-playground
            systemctl restart learn-vello
        fi
    fi
    if [[ $(readlink -f "$app") != "$release" ]]; then
        rm -rf -- "$release"
    fi
    exit "$status"
}
trap finish EXIT
trap 'exit 1' TERM INT

echo "Preparing $sha"
chmod 755 "$release"
cd "$release"
git clone -q --no-checkout --depth=1 --single-branch --branch main --no-tags "$repo" .source
[[ $(git -C .source rev-parse HEAD) == "$sha" ]] || exit 0
# Never follow repository symlinks into the host during a build.
if git -C .source ls-tree -r "$sha" | grep -E '^(120000|160000) '; then
    echo 'Unexpected symlink or submodule' >&2
    exit 1
fi
# Give even an older checkout fresh mtimes so Cargo rebuilds changed local sources.
git -C .source archive "$sha" | tar --no-same-owner --touch -xf -
rm -rf -- .source
test ! -e public/version.txt
mkdir -p public/vendor node_modules ui/target/release "$cache/target"

# Build inside containers with no host credentials or Docker socket mounted.
docker run --rm --cpus=1 --memory=1500m \
    -v "$release:/site:ro" -v "$release/public/vendor:/site/public/vendor" \
    --tmpfs /site/node_modules:exec,mode=1777 -w /site \
    node:22-bookworm-slim npm ci --no-audit --no-fund
test -s public/vendor/monaco.js
test -s public/vendor/editor.worker.js
docker run --rm --cpus=1 --memory=2600m \
    -v "$release:$app:ro" -w "$app" -v "$cache/target:$app/ui/target" \
    -v learn-vello-cargo:/usr/local/cargo/registry -e CARGO_BUILD_JOBS=1 \
    -e CARGO_PROFILE_RELEASE_OPT_LEVEL=1 -e CARGO_PROFILE_RELEASE_CODEGEN_UNITS=128 \
    rust:1-slim-bookworm cargo build --locked --manifest-path ui/Cargo.toml --release
install -m 755 "$cache/target/release/vello-gpu-playground" ui/target/release/

vello=$(git ls-remote --exit-code https://github.com/linebender/vello.git refs/heads/main | cut -f1)
[[ "$vello" =~ ^[0-9a-f]{40}$ ]]
docker build --quiet --build-arg "VELLO_MAIN=$vello" -t learn-vello-candidate compiler/base
docker run --rm -i --runtime=runsc --network=none --cpus=1 --memory=2g --memory-swap=2g \
    --pids-limit=512 --cap-drop=ALL --security-opt=no-new-privileges learn-vello-candidate \
    bash -ec 'cat >src/scene.rs; cargo-wasm wasm --bin playground -o compilation; test -s compilation' \
    < public/examples/orbit.rs

# Do not publish an obsolete build if another push arrived while we were building.
[[ $(head_sha) == "$sha" ]] || exit 0
docker tag vello-gpu-playground learn-vello-previous
switch_to "$release"
systemctl restart learn-vello
curl -fsS --retry 4 --retry-connrefused --max-time 10 http://127.0.0.1:5001/ >/dev/null
for example in orbit circle sunset text; do
    jq -Rs '{code: .}' < "public/examples/$example.rs" |
        curl -fsS --max-time 90 -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:5001/compile |
        jq -e '.success and (.code | contains("export class Preview"))' >/dev/null
done
# site.js populates the sidebar after the browser loads the page.
curl -fsS --max-time 15 https://learn-vello.com/docs/ | grep -F 'class="docs-nav"' >/dev/null
curl -fsS --max-time 15 https://learn-vello.com/docs/text.html | grep -F 'data-example="text"' >/dev/null
echo "$sha" > public/version.txt
echo "Deployed $sha"

# Keep the last working checkout available for rollback.
trap - EXIT
rm -f -- "$cache/failed"
for dir in "$releases"/*; do
    [[ "$dir" != "$previous" && "$dir" != "$release" ]] || continue
    [[ ${dir##*/} =~ ^[0-9a-f]{40}\.[[:alnum:]]{6}$ ]] || continue
    rm -rf -- "$dir"
done
