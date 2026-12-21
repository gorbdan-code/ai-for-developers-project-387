# syntax=docker/dockerfile:1

# Dev image shared by Compose services and Dev Containers.
# Base image is pinned by digest; tool versions live in mise.toml.
FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS dev

ARG MISE_VERSION=v2026.12.14

ENV DEBIAN_FRONTEND=noninteractive \
    MISE_DATA_DIR=/usr/local/share/mise \
    MISE_CACHE_DIR=/tmp/mise-cache \
    MISE_TRUSTED_CONFIG_PATHS=/workspace \
    MISE_YES=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

# Playwright browser and system libraries for the e2e scenario in ./bin/dev check.
# The version matches @playwright/test in package.json.
RUN npm install --global @playwright/test@1.66.0 \
    && playwright install --with-deps chromium \
    && rm -rf /root/.npm /var/lib/apt/lists/*

RUN curl -fsSL https://mise.jdx.dev/install.sh \
    | env MISE_VERSION="${MISE_VERSION}" MISE_INSTALL_PATH=/usr/local/bin/mise sh

WORKDIR /workspace

# Toolchain is baked into the image from mise.toml so runtime containers need no
# network access to install Node, pnpm or hk.
COPY mise.toml ./
RUN mise trust /workspace/mise.toml \
    && mise install \
    && mise reshim

ENV PATH=/usr/local/share/mise/shims:${PATH}

# Debian's /etc/profile resets PATH in login shells (`sh -lc`, `bash -lc`);
# restore the mise shims there so every shell form finds the toolchain.
RUN printf '%s\n' \
    '# Restore mise shims after /etc/profile resets PATH in login shells.' \
    'case ":$PATH:" in' \
    '  *:/usr/local/share/mise/shims:*) ;;' \
    '  *) export PATH="/usr/local/share/mise/shims:$PATH" ;;' \
    'esac' \
    > /etc/profile.d/mise.sh \
    && chmod 0644 /etc/profile.d/mise.sh

# Interactive shells also see toolchains through mise activation.
RUN printf 'eval "$(mise activate bash)"\n' >> /root/.bashrc

# Production image: a single Node process serves the API and the built frontend.
# Dependencies are installed from the lockfile and the frontend bundle is built
# inside the image; no host build artifacts or secrets are copied.
FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS production

WORKDIR /app

RUN npm install --global pnpm@12.29.0 \
    && rm -rf /root/.npm

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/backend/package.json packages/backend/package.json
COPY packages/frontend/package.json packages/frontend/package.json
RUN pnpm install --frozen-lockfile \
    --filter @call-calendar/backend... \
    --filter @call-calendar/frontend...

COPY packages/backend packages/backend
COPY packages/frontend packages/frontend
RUN pnpm --filter @call-calendar/frontend build

ENV NODE_ENV=production \
    PORT=3000 \
    FRONTEND_DIST_DIR=/app/packages/frontend/dist

EXPOSE 3000

CMD ["node", "packages/backend/src/index.ts"]
