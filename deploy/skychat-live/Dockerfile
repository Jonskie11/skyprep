FROM node:24-bookworm-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev
COPY server ./server
COPY --from=web /app/web/dist ./web/dist
ENV PORT=10000 \
    SKYCHAT_DATA=/data \
    SKYCHAT_WEB=/app/web/dist
EXPOSE 10000
VOLUME ["/data"]
CMD ["node", "server/src/server.js"]
