/**
 * Andes Market — Prueba de carga con k6
 * Duración total: ~3.5 minutos
 * Escenarios:
 *   1. Rampa de subida   (0 → 50 VUs en 30 s)
 *   2. Carga sostenida   (50 VUs durante 2 min)
 *   3. Pico de estrés    (50 → 100 VUs en 30 s, sostenido 30 s)
 *   4. Rampa de bajada   (100 → 0 VUs en 30 s)
 *
 * Uso:
 *   # Instalar k6: https://k6.io/docs/getting-started/installation/
 *   k6 run load-test/k6-load-test.js \
 *       --env ALB_URL=http://<ALB_DNS>
 *
 * Resultado en HTML:
 *   k6 run load-test/k6-load-test.js \
 *       --env ALB_URL=http://<ALB_DNS> \
 *       --out json=load-test/results/result.json
 */

import http  from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// ---- Métricas personalizadas ----
const errorRate       = new Rate('error_rate');
const getLatency      = new Trend('get_products_latency', true);
const postLatency     = new Trend('post_products_latency', true);

// ---- Configuración del test ----
export const options = {
  stages: [
    { duration: '30s', target: 50  },   // Rampa subida
    { duration: '2m',  target: 50  },   // Carga sostenida
    { duration: '30s', target: 100 },   // Pico de estrés
    { duration: '30s', target: 100 },   // Pico sostenido
    { duration: '30s', target: 0   },   // Rampa bajada
  ],
  thresholds: {
    // 95% de peticiones deben completarse en < 500 ms
    http_req_duration:      ['p(95)<500'],
    // Tasa de error menor al 1%
    error_rate:             ['rate<0.01'],
    // Latencias específicas por endpoint
    get_products_latency:   ['p(95)<400'],
    post_products_latency:  ['p(95)<600'],
  },
};

const BASE_URL = __ENV.ALB_URL || 'http://localhost:3000';

// Productos de ejemplo para POST
const PRODUCTS = [
  { name: 'Quinua Real',       description: 'Quinua orgánica del altiplano', price: 12.50, stock: 100 },
  { name: 'Maca en Polvo',     description: 'Superalimento andino',          price: 8.90,  stock: 200 },
  { name: 'Chuño Deshidratado',description: 'Papa deshidratada tradicional', price: 5.00,  stock: 150 },
  { name: 'Chicha Morada Mix', description: 'Mezcla lista para preparar',    price: 3.50,  stock: 300 },
  { name: 'Alfajores Andinos', description: 'Dulce artesanal de maíz',       price: 6.00,  stock: 80  },
];

export default function () {
  // 70% GET, 30% POST
  const rand = Math.random();

  if (rand < 0.70) {
    // ---- GET /api/products ----
    const res = http.get(`${BASE_URL}/api/products`, {
      headers: { 'Accept': 'application/json' },
      tags:    { name: 'GET /api/products' },
    });

    getLatency.add(res.timings.duration);

    const ok = check(res, {
      'GET status 200':          (r) => r.status === 200,
      'GET tiene campo version': (r) => {
        try { return JSON.parse(r.body).version !== undefined; }
        catch { return false; }
      },
      'GET tiene array data':    (r) => {
        try { return Array.isArray(JSON.parse(r.body).data); }
        catch { return false; }
      },
    });

    errorRate.add(!ok);

  } else {
    // ---- POST /api/products ----
    const product = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)];
    const payload = JSON.stringify({
      ...product,
      name: `${product.name} ${Date.now()}`,   // Nombre único
    });

    const res = http.post(`${BASE_URL}/api/products`, payload, {
      headers: {
        'Content-Type': 'application/json',
        'Accept':       'application/json',
      },
      tags: { name: 'POST /api/products' },
    });

    postLatency.add(res.timings.duration);

    const ok = check(res, {
      'POST status 201':          (r) => r.status === 201,
      'POST retorna producto':    (r) => {
        try { return JSON.parse(r.body).data.id !== undefined; }
        catch { return false; }
      },
      'POST tiene campo version': (r) => {
        try { return JSON.parse(r.body).version !== undefined; }
        catch { return false; }
      },
    });

    errorRate.add(!ok);
  }

  // Pausa realista entre peticiones (200 ms – 1 s)
  sleep(0.2 + Math.random() * 0.8);
}

// ---- Reporte de resumen personalizado ----
export function handleSummary(data) {
  return {
    'load-test/results/summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data),
  };
}

function textSummary(data) {
  const m = data.metrics;
  const fmt = (v) => (v !== undefined ? v.toFixed(2) : 'N/A');
  return `
╔══════════════════════════════════════════════════════╗
║          ANDES MARKET — RESUMEN DE CARGA             ║
╠══════════════════════════════════════════════════════╣
║  Total peticiones   : ${String(m.http_reqs?.values?.count ?? 'N/A').padEnd(28)}║
║  Duración p(95)     : ${fmt(m.http_req_duration?.values?.['p(95)'])} ms                       ║
║  Tasa de error      : ${fmt((m.error_rate?.values?.rate ?? 0) * 100)} %                        ║
║  GET p(95)          : ${fmt(m.get_products_latency?.values?.['p(95)'])} ms                     ║
║  POST p(95)         : ${fmt(m.post_products_latency?.values?.['p(95)'])} ms                    ║
╚══════════════════════════════════════════════════════╝
`;
}
