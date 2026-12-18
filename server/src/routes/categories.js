const express = require('express');
const pool = require('../config/db');
const { authenticateToken, requireFamily, requireHead } = require('../middleware/auth');
const { toIsoString } = require('../utils/helpers');

const router = express.Router();

router.use(authenticateToken, requireFamily);

function serializeCategory(row) {
  return {
    id: row.id,
    family_id: row.family_id,
    nama: row.nama,
    jenis: row.jenis,
    updated_at: toIsoString(row.updated_at),
    deleted_at: toIsoString(row.deleted_at),
  };
}

// GET /api/categories
router.get('/', async (req, res, next) => {
  try {
    const includeDeleted = req.query.include_deleted === 'true';
    const sql = includeDeleted
      ? 'SELECT * FROM categories WHERE family_id = ? ORDER BY jenis ASC, nama ASC'
      : 'SELECT * FROM categories WHERE family_id = ? AND deleted_at IS NULL ORDER BY jenis ASC, nama ASC';

    const [rows] = await pool.query(sql, [req.family.id]);
    return res.json({
      categories: rows.map(serializeCategory),
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/categories (Kepala Keluarga only)
router.post('/', requireHead, async (req, res, next) => {
  try {
    const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
    const jenis = req.body.jenis;

    if (!nama || !['pemasukan', 'pengeluaran'].includes(jenis)) {
      return res.status(400).json({
        message: "Nama kategori dan jenis ('pemasukan' atau 'pengeluaran') wajib valid.",
      });
    }

    const [dup] = await pool.query(
      'SELECT id FROM categories WHERE family_id = ? AND nama = ? AND jenis = ? AND deleted_at IS NULL LIMIT 1',
      [req.family.id, nama, jenis]
    );
    if (dup.length > 0) {
      return res.status(409).json({ message: 'Kategori dengan nama dan jenis tersebut sudah ada.' });
    }

    const [result] = await pool.query(
      'INSERT INTO categories (family_id, nama, jenis, updated_at) VALUES (?, ?, ?, UTC_TIMESTAMP(3))',
      [req.family.id, nama, jenis]
    );

    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ? LIMIT 1', [
      result.insertId,
    ]);
    return res.status(201).json({
      message: 'Kategori berhasil ditambahkan.',
      category: serializeCategory(rows[0]),
    });
  } catch (error) {
    return next(error);
  }
});

// PUT /api/categories/:id (Kepala Keluarga only)
router.put('/:id', requireHead, async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({ message: 'ID kategori tidak valid.' });
    }

    const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
    const jenis = req.body.jenis;

    if (!nama || !['pemasukan', 'pengeluaran'].includes(jenis)) {
      return res.status(400).json({
        message: "Nama kategori dan jenis ('pemasukan' atau 'pengeluaran') wajib valid.",
      });
    }

    const [existing] = await pool.query(
      'SELECT * FROM categories WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1',
      [categoryId, req.family.id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
    }

    await pool.query(
      'UPDATE categories SET nama = ?, jenis = ?, updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND family_id = ?',
      [nama, jenis, categoryId, req.family.id]
    );

    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ? LIMIT 1', [categoryId]);
    return res.json({
      message: 'Kategori berhasil diperbarui.',
      category: serializeCategory(rows[0]),
    });
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/categories/:id (Kepala Keluarga only — soft-delete)
router.delete('/:id', requireHead, async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({ message: 'ID kategori tidak valid.' });
    }

    const [existing] = await pool.query(
      'SELECT * FROM categories WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1',
      [categoryId, req.family.id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
    }

    await pool.query(
      'UPDATE categories SET deleted_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND family_id = ?',
      [categoryId, req.family.id]
    );

    return res.json({
      message: 'Kategori berhasil dihapus.',
      id: categoryId,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
