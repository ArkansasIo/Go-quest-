FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server/mysql ./server/mysql
COPY server/world ./server/world
COPY server/authority.cjs ./server/authority.cjs
COPY server/cron.cjs ./server/cron.cjs
COPY server/season.cjs ./server/season.cjs
COPY server/worlds.cjs ./server/worlds.cjs
COPY server/regions.cjs ./server/regions.cjs
COPY dist ./dist

# Fail the image build if a runtime module imported by the API was not copied.
RUN node -e "require('./server/mysql/api.cjs')"

ENV HOST=0.0.0.0
EXPOSE 8787
CMD ["node", "server/mysql/server.cjs"]
