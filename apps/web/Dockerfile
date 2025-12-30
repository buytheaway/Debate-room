FROM node:20-slim

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/providers/package.json packages/providers/package.json

RUN pnpm install

COPY . .

RUN pnpm -r build

WORKDIR /app/apps/web

EXPOSE 3000

CMD ["pnpm", "start", "-p", "3000"]
