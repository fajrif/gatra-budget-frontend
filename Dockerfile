# Build stage
FROM node:22-alpine AS build
WORKDIR /src

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
# The AI Assistant talks to the real service (/ai/v1). Set here so that a .env file with
# VITE_AI_MOCK=true cannot turn the mock on: Vite never overrides an existing variable.
ARG VITE_AI_MOCK=false
ENV VITE_AI_MOCK=$VITE_AI_MOCK
# true shows the "Arus Kas" tab in Laporan Tahunan.
ARG VITE_SHOW_ARUS_KAS=false
ENV VITE_SHOW_ARUS_KAS=$VITE_SHOW_ARUS_KAS

RUN npm run build

# Publish stage - copy built files to shared volume
FROM node:22-alpine AS runtime
RUN apk add --no-cache rsync

WORKDIR /app
COPY --from=build /src/dist ./dist

CMD ["sh", "-c", "rsync -a --delete dist/ /srv/www/ && echo 'Frontend published to /srv/www'"]
