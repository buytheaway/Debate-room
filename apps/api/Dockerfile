FROM node:20-slim

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/providers/package.json packages/providers/package.json

RUN pnpm install

COPY . .

RUN pnpm -r build

WORKDIR /app/apps/api

EXPOSE 4000

CMD ["node", "dist/index.js"]
