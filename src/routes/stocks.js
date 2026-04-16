const express = require('express');
const router = express.Router();
const pool = require('../db');

// GET /api/stocks — listar movimentações com filtros opcionais
router.get('/', async (req, res) => {
  try {
    const { materiaId, dataInicio, dataFim, tipo, limit = 100, offset = 0 } = req.query;

    let conditions = [];
    let params = [];
    let idx = 1;

    if (materiaId) {
      conditions.push(`s.materia_prima_id = $${idx++}`);
      params.push(Number(materiaId));
    }
    if (dataInicio) {
      conditions.push(`s.data >= $${idx++}`);
      params.push(new Date(dataInicio));
    }
    if (dataFim) {
      conditions.push(`s.data <= $${idx++}`);
      params.push(new Date(dataFim + 'T23:59:59'));
    }
    if (tipo === 'entrada') {
      conditions.push(`s.quer_reduzir = FALSE`);
    } else if (tipo === 'saida') {
      conditions.push(`s.quer_reduzir = TRUE`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM stocks s ${where}`,
      params
    );

    params.push(Number(limit), Number(offset));
    const result = await pool.query(
      `SELECT
         s.id,
         s.materia_prima_id,
         mp.descricao,
         mp.largura,
         mp.comprimento,
         mp.espessura,
         s.quer_reduzir,
         s.quantidade,
         s.quantidade_resultante,
         s.observacao,
         s.data
       FROM stocks s
       JOIN materias_primas mp ON mp.id = s.materia_prima_id
       ${where}
       ORDER BY s.data DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      params
    );

    res.json({
      total: Number(countResult.rows[0].count),
      movimentacoes: result.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao listar movimentações.' });
  }
});

// GET /api/stocks/dashboard — estatísticas para o dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const [totais, stockBaixo, stockAlto, recentes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) AS total_materias,
          COALESCE(SUM(quantidade), 0) AS quantidade_total
        FROM materias_primas
      `),
      pool.query(`
        SELECT COUNT(*) AS count
        FROM materias_primas
        WHERE estoque_minimo > 0 AND quantidade <= estoque_minimo
      `),
      pool.query(`
        SELECT COUNT(*) AS count
        FROM materias_primas
        WHERE estoque_maximo > 0 AND quantidade >= estoque_maximo
      `),
      pool.query(`
        SELECT
          s.id, s.quer_reduzir, s.quantidade, s.data,
          mp.descricao
        FROM stocks s
        JOIN materias_primas mp ON mp.id = s.materia_prima_id
        ORDER BY s.data DESC
        LIMIT 10
      `),
    ]);

    res.json({
      total_materias: Number(totais.rows[0].total_materias),
      quantidade_total: Number(totais.rows[0].quantidade_total),
      stock_baixo: Number(stockBaixo.rows[0].count),
      stock_alto: Number(stockAlto.rows[0].count),
      movimentacoes_recentes: recentes.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao obter dados do dashboard.' });
  }
});

// GET /api/stocks/:id — obter uma movimentação
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT s.*, mp.descricao, mp.largura, mp.comprimento, mp.espessura
       FROM stocks s
       JOIN materias_primas mp ON mp.id = s.materia_prima_id
       WHERE s.id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erro: 'Movimentação não encontrada.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao obter movimentação.' });
  }
});

// POST /api/stocks — registar movimentação (entrada ou saída)
router.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const { materia_prima_id, quer_reduzir, quantidade, observacao } = req.body;

    if (!materia_prima_id || quantidade == null) {
      return res.status(400).json({ erro: 'Campos obrigatórios: materia_prima_id, quantidade.' });
    }
    if (Number(quantidade) <= 0) {
      return res.status(400).json({ erro: 'A quantidade deve ser maior que zero.' });
    }

    await client.query('BEGIN');

    // Bloquear e ler a matéria-prima
    const mpResult = await client.query(
      'SELECT * FROM materias_primas WHERE id = $1 FOR UPDATE',
      [Number(materia_prima_id)]
    );
    if (mpResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Matéria-prima não encontrada.' });
    }

    const mp = mpResult.rows[0];
    const qtd = Number(quantidade);
    const reduzir = Boolean(quer_reduzir);
    let novaQuantidade;

    if (reduzir) {
      if (mp.quantidade < qtd) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          erro: `Stock insuficiente. Stock atual: ${mp.quantidade}, pedido: ${qtd}.`,
        });
      }
      novaQuantidade = Number(mp.quantidade) - qtd;
    } else {
      novaQuantidade = Number(mp.quantidade) + qtd;
    }

    // Atualizar stock na matéria-prima
    await client.query(
      'UPDATE materias_primas SET quantidade = $1 WHERE id = $2',
      [novaQuantidade, mp.id]
    );

    // Inserir movimentação
    const stockResult = await client.query(
      `INSERT INTO stocks (materia_prima_id, quer_reduzir, quantidade, quantidade_resultante, observacao)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [mp.id, reduzir, qtd, novaQuantidade, observacao || null]
    );

    await client.query('COMMIT');

    res.status(201).json({
      movimentacao: stockResult.rows[0],
      quantidade_atual: novaQuantidade,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ erro: 'Erro ao registar movimentação.' });
  } finally {
    client.release();
  }
});

module.exports = router;
