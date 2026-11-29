# ============================================
# Stage 1: Dependencies Installation Stage
# ============================================
ARG NODE_VERSION=24.13.0-slim

FROM node:${NODE_VERSION} AS dependencies

WORKDIR /app

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* pnpm-workspace.yaml* .npmrc* ./
COPY prisma ./prisma/
COPY prisma.config.* ./

RUN --mount=type=cache,target=/root/.npm \
    --mount=type=cache,target=/usr/local/share/.cache/yarn \
    --mount=type=cache,target=/root/.local/share/pnpm/store \
  if [ -f package-lock.json ]; then \
    npm ci --no-audit --no-fund; \
  elif [ -f yarn.lock ]; then \
    corepack enable yarn && yarn install --frozen-lockfile --production=false; \
  elif [ -f pnpm-lock.yaml ]; then \
    corepack enable pnpm && pnpm install --frozen-lockfile; \
  else \
    echo "No lockfile found." && exit 1; \
  fi

# ============================================
# Stage 2: Build Next.js application in standalone mode
# ============================================
FROM node:${NODE_VERSION} AS builder

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN mkdir -p /app/public

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN DATABASE_URL="postgresql://user:pass@localhost:5432/db" npx prisma generate

RUN SKIP_ENV_VALIDATION=1 \
    LOG_LEVEL="info" \
    USE_MOCK_AI="false" \
    TELEGRAM_BOT_MODE="webhook" \
    BETTER_AUTH_URL="http://localhost:3000" \
    AI_API_URL="http://localhost:8000" \
    TELEGRAM_WEBHOOK_URL="https://example.com/api/telegram/webhook" \
    GOOGLE_CLIENT_ID="dummy-google-client-id" \
    GOOGLE_CLIENT_SECRET="dummy-google-client-secret" \
    BETTER_AUTH_SECRET="dummy-build-secret-minimal-32-karakter-panjangnya" \
    DATABASE_URL="postgresql://user:pass@localhost:5432/db" \
    TELEGRAM_BOT_TOKEN="123456789:AABBCCDDEEFFaabbccddeeff-dummy" \
    TELEGRAM_WEBHOOK_SECRET="dummy-webhook-secret" \
    AI_API_KEY="dummy-ai-api-key" \
    NEXT_PUBLIC_TELEGRAM_BOT_URL="https://t.me/dummy_bot" \
    S3_BUCKET_NAME="dummy-bucket" \
    S3_REGION="us-west-000" \
    S3_PUBLIC_URL="https://s3.us-west-000.backblazeb2.com/dummy-bucket" \
    S3_ENDPOINT="https://s3.us-west-000.backblazeb2.com" \
    S3_ACCESS_KEY_ID="dummy-access-key" \
    S3_SECRET_ACCESS_KEY="dummy-secret-key" \
    npm run build

# ============================================
# Stage 3: Run Next.js application
# ============================================
FROM node:${NODE_VERSION} AS runner

WORKDIR /app

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder --chown=node:node /app/public ./public

RUN mkdir .next && chown node:node .next

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

USER node

EXPOSE 3000

CMD ["node", "server.js"]