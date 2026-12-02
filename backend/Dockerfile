FROM node:22-alpine

# Configurar zona horaria de Argentina (UTC-3) para plazos de subasta precisos
RUN apk add --no-cache tzdata
ENV TZ=America/Argentina/Buenos_Aires

WORKDIR /app

# Copiar dependencias e instalarlas de forma determinística en modo producción
COPY package*.json ./
RUN npm ci --omit=dev

# Copiar código del servidor y datos iniciales
COPY server.js defaults.json ./

# Carpetas para persistencia de datos con permisos de usuario no-root
RUN mkdir -p /app/data /app/uploads && chown -R node:node /app

ENV PORT=4800
ENV NODE_ENV=production

USER node

EXPOSE 4800

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4800/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--experimental-sqlite", "server.js"]
