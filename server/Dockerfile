# Better Auth server for Roadside Rooms (Hono + SQLite).
FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

# `start` runs migrations (idempotent) before serving.
CMD ["npm", "run", "start"]
