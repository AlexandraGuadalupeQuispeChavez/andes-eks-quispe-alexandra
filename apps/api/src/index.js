'use strict';

const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

// Configuración desde variables de entorno (inyectadas por ConfigMap/Secret en K8s)
const API_VERSION  = process.env.API_VERSION  || '1.0.0';
const PORT         = parseInt(process.env.PORT || '3000', 10);
const DB_HOST      = process.env.DB_HOST      || 'db';
const DB_PORT      = parseInt(process.env.DB_PORT || '5432', 10);
const DB_NAME      = process.env.DB_NAME      || 'andesdb';
const DB_USER      = process.env.DB_USER      || 'andesuser';
const DB_PASSWORD  = process.env.DB_PASSWORD  || '';

const pool = new Pool({
  host:     DB_HOST,
  port:     DB_PORT,
  database: DB_NAME,
  user:     DB_USER,
  password: DB_PASSWORD,
  max:      10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Inicializar tabla de productos
async function initDb() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS products (
        id          SERIAL PRIMARY KEY,
        name        VARCHAR(255) NOT NULL,
        description TEXT,
        price       NUMERIC(10,2) NOT NULL DEFAULT 0,
        stock       INTEGER NOT NULL DEFAULT 0,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log('DB inicializada correctamente');
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------
// Healthcheck / readiness
// ---------------------------------------------------------------
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: API_VERSION });
});

app.get('/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ready', version: API_VERSION });
  } catch (err) {
    res.status(503).json({ status: 'not ready', error: err.message });
  }
});

// ---------------------------------------------------------------
// GET /api/products  - Listar todos los productos
// ---------------------------------------------------------------
app.get('/api/products', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM products ORDER BY created_at DESC'
    );
    res.json({ version: API_VERSION, data: rows });
  } catch (err) {
    console.error('Error al obtener productos:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ---------------------------------------------------------------
// POST /api/products  - Crear un producto
// ---------------------------------------------------------------
app.post('/api/products', async (req, res) => {
  const { name, description, price, stock } = req.body;

  if (!name || price === undefined) {
    return res.status(400).json({ error: 'name y price son obligatorios' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO products (name, description, price, stock)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description || '', parseFloat(price), parseInt(stock || 0, 10)]
    );
    res.status(201).json({ version: API_VERSION, data: rows[0] });
  } catch (err) {
    console.error('Error al crear producto:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ---------------------------------------------------------------
// Arranque del servidor
// ---------------------------------------------------------------
initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Andes Market API v${API_VERSION} escuchando en :${PORT}`);
    });
  })
  .catch((err) => {
    console.error('No se pudo inicializar la DB:', err.message);
    process.exit(1);
  });
