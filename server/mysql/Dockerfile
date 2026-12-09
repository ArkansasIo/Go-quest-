FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server/mysql ./server/mysql
COPY server/world ./server/world
COPY server/worlds.cjs ./server/worlds.cjs
COPY server/regions.cjs ./server/regions.cjs
COPY dist ./dist

ENV HOST=0.0.0.0
EXPOSE 8787
CMD ["node", "server/mysql/server.cjs"]
