FROM rust:1-slim-bookworm AS toolchain

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM toolchain AS tools

RUN apt-get update && apt-get install -y --no-install-recommends libssl-dev pkg-config
RUN cargo install --locked --version 0.2.130 --bin wasm-bindgen wasm-bindgen-cli

COPY asm-cleanup /asm-cleanup
COPY modify-cargo-toml /modify-cargo-toml
COPY orchestrator /orchestrator
RUN cargo install --locked --path /orchestrator --bin worker

FROM toolchain AS wasm
RUN rustup target add wasm32-unknown-unknown \
    && useradd --create-home --home-dir /playground playground

FROM wasm AS dependencies
RUN apt-get update && apt-get install -y --no-install-recommends jq
USER playground
WORKDIR /playground
ENV CARGO_HOME=/playground/.cargo
COPY --chown=playground Cargo.toml Cargo.lock ./
COPY --chown=playground src/ src/
ARG VELLO_MAIN
# Keep Cargo's build cache across upstream commits. Only export the exact
# libraries Cargo selected this time, never stale artifacts from the cache.
SHELL ["/bin/bash", "-euo", "pipefail", "-c"]
RUN --mount=type=cache,id=vello-cargo,target=/playground/.cargo,uid=1000,gid=1000,sharing=locked \
    --mount=type=cache,id=vello-target,target=/playground/target,uid=1000,gid=1000,sharing=locked \
    cargo update -p vello_gpu ${VELLO_MAIN:+--precise "$VELLO_MAIN"}; \
    mkdir deps; \
    cargo build --locked --target wasm32-unknown-unknown --bin playground --message-format=json-render-diagnostics \
    | jq -r 'select(.reason == "compiler-artifact") | .filenames[] | select(endswith(".so") or (contains("/wasm32-unknown-unknown/") and endswith(".rlib")))' \
    | xargs -d '\n' cp -t deps

# The editor needs Rust sources, whereas compiler workers only need the rlibs.
# Both images use the lockfile resolved by the same dependency build.
FROM wasm AS analyzer
RUN rustup component add rust-analyzer rust-src \
    && install -d -o playground -g playground /vendor
USER playground
WORKDIR /playground
COPY --from=dependencies --chown=playground /playground/Cargo.toml /playground/Cargo.lock ./
COPY --chown=playground src/ src/
ENV CARGO_HOME=/tmp/cargo CARGO_TARGET_DIR=/tmp/target
RUN --mount=type=cache,id=vello-cargo,target=/tmp/cargo,uid=1000,gid=1000,sharing=locked \
    mkdir .cargo && cargo vendor --locked --versioned-dirs /vendor > .cargo/config.toml
ENV CARGO_NET_OFFLINE=true
RUN rust-analyzer --version && cargo metadata --locked --offline --format-version 1 \
    --filter-platform wasm32-unknown-unknown > /dev/null
ENTRYPOINT ["rust-analyzer"]

FROM wasm
COPY --from=tools /usr/local/cargo/bin/worker /usr/local/bin/
COPY --from=tools /usr/local/cargo/bin/wasm-bindgen /usr/local/bin/
COPY --chmod=755 cargo-wasm /usr/local/bin/
USER playground
WORKDIR /playground
COPY --from=dependencies /playground/deps/ deps/
COPY --from=dependencies --chown=playground /playground/Cargo.toml /playground/Cargo.lock ./
COPY --chown=playground src/ src/

# Bound the worker lifetime even if the web service exits unexpectedly.
ENTRYPOINT ["timeout", "--kill-after=5s", "45s"]
CMD ["worker", "/playground"]
