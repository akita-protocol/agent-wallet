# Akita signal server. Build from the repository root:
#   docker build -f packages/signal-server/Dockerfile -t akita-signal .

# BUILD
FROM node:22-alpine AS builder
RUN npm install -g pnpm@10.28.0
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/signal-server/package.json packages/signal-server/
RUN pnpm install --frozen-lockfile --filter @akta/signal-server...
COPY packages/signal-server packages/signal-server
RUN pnpm --filter @akta/signal-server test \
 && pnpm --filter @akta/signal-server build \
 && pnpm --filter @akta/signal-server deploy --legacy --prod /out

# PACKAGE
FROM node:22-alpine
ENV NODE_ENV=production PORT=5000
WORKDIR /app
COPY --from=builder /out ./
USER node
EXPOSE 5000/tcp
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:5000/healthz || exit 1
CMD ["node", "dist/index.js"]
