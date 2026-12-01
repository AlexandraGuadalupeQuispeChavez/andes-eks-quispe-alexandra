# Load Test — Andes Market

## Requisitos

| Herramienta | Instalación |
|-------------|-------------|
| k6          | https://k6.io/docs/get-started/installation/ |
| curl        | incluido en Linux/macOS/WSL |
| python3     | para parsear JSON en curl-rollout.sh |

## 1. Prueba de carga completa (~3.5 min)

```bash
# Exportar la URL del ALB (obtener con: kubectl get ingress -n andes-prod)
export ALB_URL=http://$(kubectl get ingress andes-ingress -n andes-prod \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

# Ejecutar k6
k6 run load-test/k6-load-test.js --env ALB_URL=$ALB_URL
```

Escenarios incluidos:
- Rampa 0 → 50 VUs en 30 s
- Carga sostenida 50 VUs durante 2 min
- Pico 50 → 100 VUs durante 1 min
- Rampa de bajada en 30 s

## 2. Bucle curl durante rolling update (zero-downtime)

**Terminal 1** — iniciar el bucle:
```bash
chmod +x load-test/curl-rollout.sh
./load-test/curl-rollout.sh $ALB_URL/api/products
```

**Terminal 2** — lanzar el rollout:
```bash
# Actualizar a v1.1.0
kubectl set image deployment/api \
  api=<ECR_URL>/andes-market/api:v1.1.0 \
  -n andes-prod

kubectl rollout status deployment/api -n andes-prod
```

Observar en Terminal 1 que todos los requests retornan `200 OK`
sin interrupciones. El campo `version` cambiará de `1.0.0` a `1.1.0`
gradualmente a medida que los pods nuevos entran en servicio.

## 3. Verificar HPA durante la carga

```bash
# En otra terminal, monitorear el HPA en tiempo real
watch -n 5 kubectl get hpa api-hpa -n andes-prod

# Ver pods escalando
watch -n 5 kubectl get pods -n andes-prod -l app=api
```

## 4. Resultados

Los logs se guardan en `load-test/results/` (excluidos del repo por `.gitignore`).
