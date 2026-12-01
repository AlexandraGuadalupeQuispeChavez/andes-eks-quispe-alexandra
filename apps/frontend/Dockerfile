# =============================================================
# Etapa 1: builder (copia archivos estáticos)
# =============================================================
FROM node:20-alpine AS builder

# En proyectos más complejos aquí se ejecutaría npm run build.
# Para este sitio estático solo copiamos los fuentes.
WORKDIR /build
COPY src/ ./

# =============================================================
# Etapa 2: imagen final con Nginx (non-root en puerto 8080)
# =============================================================
FROM nginx:1.27-alpine AS runtime

LABEL maintainer="Alexandra Guadalupe Quispe Chavez"
LABEL project="AP7 - Andes Market"

# Eliminar configuración por defecto de Nginx
RUN rm /etc/nginx/conf.d/default.conf

# Copiar configuración personalizada
COPY nginx.conf /etc/nginx/conf.d/andes-market.conf

# Copiar archivos estáticos desde el builder
COPY --from=builder /build/ /usr/share/nginx/html/

# Permitir que Nginx corra como usuario no root en puerto no privilegiado
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx \
 && chmod -R 755 /usr/share/nginx/html \
 && touch /var/run/nginx.pid \
 && chown nginx:nginx /var/run/nginx.pid

USER nginx

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:8080/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
