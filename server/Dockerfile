# Build from the repository root: docker build -f server/Dockerfile .
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app/server

COPY server/package.json server/package-lock.json server/.npmrc ./
RUN npm ci --omit=dev && npm cache clean --force

COPY shared /app/shared
COPY server/ ./

USER node
EXPOSE 4000
CMD ["node", "index.ts"]
