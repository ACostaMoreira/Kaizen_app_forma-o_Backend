require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());

// Rotas
const materiasPrimasRouter = require('./routes/materiasPrimas');
const stocksRouter = require('./routes/stocks');

app.use('/api/materias-primas', materiasPrimasRouter);
app.use('/api/stocks', stocksRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Executar migrações na inicialização
async function runMigrations() {
  const sqlPath = path.join(__dirname, 'migrations', '001_init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  try {
    await pool.query(sql);
    console.log('Migrações executadas com sucesso.');
  } catch (err) {
    console.error('Erro ao executar migrações:', err.message);
    process.exit(1);
  }
}

async function start() {
  await runMigrations();
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`Servidor a correr em http://localhost:${PORT}`);
  });
}

start();
