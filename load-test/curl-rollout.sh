#!/usr/bin/env bash
# =============================================================
# curl-rollout.sh
# Bucle de curl durante un rolling update para verificar
# que no hay cortes de servicio (zero-downtime deployment).
#
# Uso:
#   chmod +x load-test/curl-rollout.sh
#   ./load-test/curl-rollout.sh http://<ALB_DNS>/api/products
#
# En otra terminal, lanzar el rollout:
#   kubectl set image deployment/api \
#     api=<ECR_URL>/andes-market/api:v1.1.0 \
#     -n andes-prod
# =============================================================

set -euo pipefail

ALB_URL="${1:-http://localhost:3000/api/products}"
INTERVAL="${2:-0.5}"          # segundos entre peticiones
TOTAL_REQUESTS=0
ERRORS=0
START_TIME=$(date +%s)
LOG_FILE="load-test/results/curl-rollout-$(date +%Y%m%d-%H%M%S).log"

mkdir -p load-test/results

echo "════════════════════════════════════════════════"
echo "  Andes Market — Bucle curl durante rollout"
echo "  URL:       ${ALB_URL}"
echo "  Intervalo: ${INTERVAL}s"
echo "  Log:       ${LOG_FILE}"
echo "  Ctrl+C para detener"
echo "════════════════════════════════════════════════"
echo ""

trap 'summary' INT TERM

summary() {
  END_TIME=$(date +%s)
  DURATION=$((END_TIME - START_TIME))
  ERROR_RATE=$(awk "BEGIN { printf \"%.2f\", (${ERRORS}/${TOTAL_REQUESTS:-1})*100 }")
  echo ""
  echo "════════════════════════════════════════════════"
  echo "  RESUMEN"
  echo "  Duración:       ${DURATION}s"
  echo "  Total requests: ${TOTAL_REQUESTS}"
  echo "  Errores (4xx/5xx/timeout): ${ERRORS}"
  echo "  Tasa de error:  ${ERROR_RATE}%"
  echo "  Log guardado:   ${LOG_FILE}"
  echo "════════════════════════════════════════════════"
  exit 0
}

SEQ=0
while true; do
  SEQ=$((SEQ + 1))
  TOTAL_REQUESTS=$((TOTAL_REQUESTS + 1))
  TIMESTAMP=$(date +"%H:%M:%S.%3N")

  # Petición con timeout de 5 s; guarda HTTP status code
  HTTP_CODE=$(curl -s -o /tmp/curl_body.txt -w "%{http_code}" \
    --max-time 5 \
    -H "Accept: application/json" \
    "${ALB_URL}" 2>/dev/null || echo "000")

  # Extraer versión de la API si la respuesta es JSON
  API_VER=$(python3 -c "
import json, sys
try:
    d = json.load(open('/tmp/curl_body.txt'))
    print(d.get('version','?'))
except:
    print('?')
" 2>/dev/null || echo "?")

  if [[ "${HTTP_CODE}" == "200" ]]; then
    STATUS="✔ OK   [v${API_VER}]"
  elif [[ "${HTTP_CODE}" == "000" ]]; then
    STATUS="✖ TIMEOUT"
    ERRORS=$((ERRORS + 1))
  else
    STATUS="✖ HTTP ${HTTP_CODE}"
    ERRORS=$((ERRORS + 1))
  fi

  LINE="${TIMESTAMP} | #${SEQ} | ${STATUS}"
  echo "${LINE}"
  echo "${LINE}" >> "${LOG_FILE}"

  sleep "${INTERVAL}"
done
