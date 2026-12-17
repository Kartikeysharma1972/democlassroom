# School Admin Portal — Express API serving the built React client on one port.
# Reads Classroom AI's SQLite (mounted read-only) and AI Tutor's MongoDB.
FROM node:20-slim

# better-sqlite3 is a native module, so it needs a toolchain to build.
RUN apt-get update && apt-get install -y --no-install-recommends python3 build-essential \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install both halves first so a source edit doesn't re-run npm install.
COPY server/package*.json server/
RUN cd server && npm install --omit=dev

COPY client/package*.json client/
RUN cd client && npm install --include=dev

COPY . .
RUN cd client && npm run build

# server.js serves ../client/dist when NODE_ENV=production.
ENV PORT=5001 NODE_ENV=production
EXPOSE 5001
CMD ["node", "server/server.js"]
