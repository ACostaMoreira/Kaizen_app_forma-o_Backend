const express = require('express');
const router = express.Router();
const QRCode = require('qrcode');
const pool = require('../db');

// GET /api/materias-primas — listar todas
router.get('/', async (req, res) => {
  try {
    const { search = '' } = req.query;
    const result = await pool.query(
      `SELECT * FROM materias_primas
       WHERE descricao ILIKE $1
       ORDER BY descricao ASC`,
      [`%${search}%`]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao listar matérias-primas.' });
  }
});

// GET /api/materias-primas/:id — obter uma
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM materias_primas WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erro: 'Matéria-prima não encontrada.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao obter matéria-prima.' });
  }
});

// GET /api/materias-primas/:id/qrcode — gerar QR Code
router.get('/:id/qrcode', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM materias_primas WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erro: 'Matéria-prima não encontrada.' });
    }
    const mp = result.rows[0];
    const payload = JSON.stringify({ tipo: 'MP', id: mp.id });
    const qrDataUrl = await QRCode.toDataURL(payload, {
      width: 300,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });
    res.json({
      qrcode: qrDataUrl,
      dados: mp,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao gerar QR Code.' });
  }
});

// POST /api/materias-primas — criar
router.post('/', async (req, res) => {
  try {
    const { descricao, largura, comprimento, espessura, quantidade, estoque_minimo, estoque_maximo } = req.body;

    if (!descricao || largura == null || comprimento == null || espessura == null) {
      return res.status(400).json({ erro: 'Campos obrigatórios: descrição, largura, comprimento, espessura.' });
    }

    const result = await pool.query(
      `INSERT INTO materias_primas
         (descricao, largura, comprimento, espessura, quantidade, estoque_minimo, estoque_maximo)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        descricao.trim(),
        Number(largura),
        Number(comprimento),
        Number(espessura),
        Number(quantidade) || 0,
        Number(estoque_minimo) || 0,
        Number(estoque_maximo) || 0,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe uma matéria-prima com essa descrição e dimensões.' });
    }
    console.error(err);
    res.status(500).json({ erro: 'Erro ao criar matéria-prima.' });
  }
});

// PUT /api/materias-primas/:id — atualizar
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { descricao, largura, comprimento, espessura, estoque_minimo, estoque_maximo } = req.body;

    if (!descricao || largura == null || comprimento == null || espessura == null) {
      return res.status(400).json({ erro: 'Campos obrigatórios: descrição, largura, comprimento, espessura.' });
    }

    const result = await pool.query(
      `UPDATE materias_primas
       SET descricao = $1, largura = $2, comprimento = $3, espessura = $4,
           estoque_minimo = $5, estoque_maximo = $6
       WHERE id = $7
       RETURNING *`,
      [
        descricao.trim(),
        Number(largura),
        Number(comprimento),
        Number(espessura),
        Number(estoque_minimo) || 0,
        Number(estoque_maximo) || 0,
        id,
      ]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erro: 'Matéria-prima não encontrada.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe uma matéria-prima com essa descrição e dimensões.' });
    }
    console.error(err);
    res.status(500).json({ erro: 'Erro ao atualizar matéria-prima.' });
  }
});

// DELETE /api/materias-primas/:id — eliminar
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'DELETE FROM materias_primas WHERE id = $1 RETURNING id',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erro: 'Matéria-prima não encontrada.' });
    }
    res.json({ mensagem: 'Matéria-prima eliminada com sucesso.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao eliminar matéria-prima.' });
  }
});

module.exports = router;
