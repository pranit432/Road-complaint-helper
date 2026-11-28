FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 ships ready-made binaries. Skipping install scripts stops some npm
# versions from compiling it from source, which would need Python and a compiler.
RUN npm ci --ignore-scripts

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 DB_PATH=/app/data/app.db
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
EXPOSE 3000
# A mounted volume (for example on Railway) can be owned by root.
# Give the data folder to the "node" user at start, then run the server as that user.
CMD ["sh", "-c", "mkdir -p \"$(dirname \"$DB_PATH\")\" && chown -R node:node \"$(dirname \"$DB_PATH\")\" && exec setpriv --reuid=node --regid=node --init-groups node server.js"]
