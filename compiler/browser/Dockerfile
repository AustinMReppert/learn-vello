# Build-time tools for static assets. No compiler service runs in this image.
FROM node:22-bookworm-slim AS node
FROM rust:1-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && rustup toolchain install 1.98.1 --profile minimal --component rust-src --target wasm32-unknown-unknown \
    && rustup toolchain install stable --profile minimal --target wasm32-wasip1
WORKDIR /site
CMD ["sh", "-ec", "npm ci --no-audit --no-fund && npm run build:compiler"]
