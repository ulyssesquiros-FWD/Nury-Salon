FROM node:24-alpine AS base

WORKDIR /app

# Dependencias de producción
COPY package*.json ./
RUN npm ci --omit=dev

# Código fuente
COPY . .

# Directorio persistente para comprobantes y usuario sin privilegios root
RUN mkdir -p /app/uploads/receipts && chown -R node:node /app
USER node

ENV NODE_ENV=production
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
