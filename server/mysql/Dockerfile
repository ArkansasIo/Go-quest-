FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server/mysql ./server/mysql
COPY dist ./dist

ENV HOST=0.0.0.0
EXPOSE 8787
CMD ["node", "server/mysql/server.cjs"]
