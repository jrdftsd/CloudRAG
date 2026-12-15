# CloudRAG app. Run it with compose.yaml; see docs/docker-app.md.
FROM node:24.19.0-bookworm-slim@sha256:a9f5f7c91a432850b2a8a7797adf5eadb6c733ceed61167806cee7ea7fbc29df

WORKDIR /app
COPY package.json package-lock.json ./
# Dev dependencies stay installed: the server uses ajv at runtime.
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build && mkdir -p data/generated/collections && chown -R node:node data/generated

ENV CLOUDRAG_LISTEN_HOST=0.0.0.0
USER node
EXPOSE 3001
# Offline check of the bundled documents; it does not call Ollama, Qdrant or OpenAI.
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/reviews/versioning/ready').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "backend/scripts/serve.js"]
