

require('dotenv').config();

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const caCertificate = process.env.SUPABASE_DB_CA
  || fs.readFileSync(path.join(__dirname, 'supabase-ca.crt'), 'utf8');

const pool = new Pool({
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,

  ssl: {
    ca: caCertificate,
    rejectUnauthorized: true
  },

  max: 5,
  connectionTimeoutMillis: 10000
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL connection error:', err.message);
});

module.exports = pool;
