FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY client client
COPY server/src/config/storageEndpoint.js server/src/config/storageEndpoint.js
ARG STORAGE_PROVIDER
ARG B2_ENDPOINT
ARG R2_ENDPOINT
ARG VITE_TURNSTILE_SITE_KEY
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci -w server --omit=dev
COPY server/src server/src
COPY --from=build /app/client/dist client/dist
USER node
ENV NODE_ENV=production
EXPOSE 5000
CMD ["node","server/src/server.js"]
