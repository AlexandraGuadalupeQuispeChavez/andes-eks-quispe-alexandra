# =============================================================
# Etapa 1: build/dependencias
# =============================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Solo copiar manifiestos primero para aprovechar la caché de capas
COPY package*.json ./
RUN npm install --omit=dev

# Copiar código fuente
COPY src/ ./src/

# =============================================================
# Etapa 2: imagen final mínima (no root)
# =============================================================
FROM node:20-alpine AS runtime

# Metadatos
LABEL maintainer="Alexandra Guadalupe Quispe Chavez"
LABEL project="AP7 - Andes Market"

# Crear usuario no root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copiar solo lo necesario desde el builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
COPY package.json ./

# Ajustar permisos
RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "src/index.js"]
