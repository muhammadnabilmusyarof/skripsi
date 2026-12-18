const crypto = require('crypto');
const express = require('express');
const pool = require('../config/db');
const { authenticateToken, requireFamily } = require('../middleware/auth');
const { isValidDateString, isValidUuid, toIsoString } = require('../utils/helpers');

const router = express.Router();

router.use(authenticateToken, requireFamily);

function serializeTransaction(row) {
  return {
    id: row.id,
    family_id: row.family_id,
    user_id: row.user_id,
    category_id: row.category_id,
    jenis: row.jenis,
    nominal: Number(row.nominal),
    tanggal: row.tanggal,
    catatan: row.catatan || '',
    updated_at: toIsoString(row.updated_at),
    deleted_at: toIsoString(row.deleted_at),
    nama_kategori: row.nama_kategori || null,
    nama_anggota: row.nama_anggota || null,
  };
}

// GET /api/transactions
router.get('/', async (req, res, next) => {
  try {
    const conditions = ['t.family_id = ?', 't.deleted_at IS NULL'];
    const params = [req.family.id];

    if (req.query.bulan && /^\d{4}-\d{2}$/.test(req.query.bulan)) {
      conditions.push("DATE_FORMAT(t.tanggal, '%Y-%m') = ?");
      params.push(req.query.bulan);
    }
    if (req.query.tanggal_mulai && isValidDateString(req.query.tanggal_mulai)) {
      conditions.push('t.tanggal >= ?');
      params.push(req.query.tanggal_mulai);
    }
    if (req.query.tanggal_selesai && isValidDateString(req.query.tanggal_selesai)) {
      conditions.push('t.tanggal <= ?');
      params.push(req.query.tanggal_selesai);
    }
    if (req.query.category_id) {
      const catId = Number(req.query.category_id);
      if (Number.isInteger(catId) && catId > 0) {
        conditions.push('t.category_id = ?');
        params.push(catId);
      }
    }
    if (req.query.jenis && ['pemasukan', 'pengeluaran'].includes(req.query.jenis)) {
      conditions.push('t.jenis = ?');
      params.push(req.query.jenis);
    }
    if (req.query.user_id) {
      const uid = Number(req.query.user_id);
      if (Number.isInteger(uid) && uid > 0) {
        conditions.push('t.user_id = ?');
        params.push(uid);
      }
    }

    const sql = `
      SELECT t.*, c.nama AS nama_kategori, u.nama AS nama_anggota
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      LEFT JOIN users u ON u.id = t.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY t.tanggal DESC, t.updated_at DESC
    `;

    const [rows] = await pool.query(sql, params);
    return res.json({
      transactions: rows.map(serializeTransaction),
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/transactions
router.post('/', async (req, res, next) => {
  try {
    const id = req.body.id ? String(req.body.id).trim() : crypto.randomUUID();
    const categoryId = Number(req.body.category_id);
    const jenis = req.body.jenis;
    const nominal = Number(req.body.nominal);
    const tanggal = req.body.tanggal;
    const catatan = typeof req.body.catatan === 'string' ? req.body.catatan.trim() : '';

    if (!isValidUuid(id)) {
      return res.status(400).json({ message: 'Format UUID transaksi tidak valid.' });
    }
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({ message: 'Kategori wajib dipilih.' });
    }
    if (!['pemasukan', 'pengeluaran'].includes(jenis)) {
      return res.status(400).json({ message: 'Jenis transaksi tidak valid.' });
    }
    if (!Number.isFinite(nominal) || nominal <= 0) {
      return res.status(400).json({ message: 'Nominal harus lebih besar dari 0.' });
    }
    if (!isValidDateString(tanggal)) {
      return res.status(400).json({ message: 'Format tanggal harus YYYY-MM-DD.' });
    }

    const [cats] = await pool.query(
      'SELECT id, jenis FROM categories WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1',
      [categoryId, req.family.id]
    );
    if (cats.length === 0) {
      return res.status(400).json({ message: 'Kategori tidak ditemukan untuk keluarga ini.' });
    }

    await pool.query(
      `INSERT INTO transactions (id, family_id, user_id, category_id, jenis, nominal, tanggal, catatan, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
      [id, req.family.id, req.user.id, categoryId, jenis, nominal, tanggal, catatan]
    );

    const [rows] = await pool.query(
      `SELECT t.*, c.nama AS nama_kategori, u.nama AS nama_anggota
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE t.id = ? LIMIT 1`,
      [id]
    );

    return res.status(201).json({
      message: 'Transaksi berhasil disimpan.',
      transaction: serializeTransaction(rows[0]),
    });
  } catch (error) {
    return next(error);
  }
});

// PUT /api/transactions/:id
router.put('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id).trim();
    const [existingRows] = await pool.query(
      'SELECT * FROM transactions WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1',
      [id, req.family.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Transaksi tidak ditemukan.' });
    }

    const existing = existingRows[0];
    if (req.family.peran !== 'kepala' && existing.user_id !== req.user.id) {
      return res.status(403).json({
        message: 'Anggota keluarga hanya dapat mengubah catatan transaksi miliknya sendiri.',
      });
    }

    const categoryId = Number(req.body.category_id ?? existing.category_id);
    const jenis = req.body.jenis ?? existing.jenis;
    const nominal = Number(req.body.nominal ?? existing.nominal);
    const tanggal = req.body.tanggal ?? existing.tanggal;
    const catatan =
      req.body.catatan !== undefined ? String(req.body.catatan).trim() : existing.catatan;

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({ message: 'Kategori tidak valid.' });
    }
    if (!['pemasukan', 'pengeluaran'].includes(jenis)) {
      return res.status(400).json({ message: 'Jenis transaksi tidak valid.' });
    }
    if (!Number.isFinite(nominal) || nominal <= 0) {
      return res.status(400).json({ message: 'Nominal harus lebih besar dari 0.' });
    }
    if (!isValidDateString(tanggal)) {
      return res.status(400).json({ message: 'Format tanggal harus YYYY-MM-DD.' });
    }

    const [cats] = await pool.query(
      'SELECT id FROM categories WHERE id = ? AND family_id = ? LIMIT 1',
      [categoryId, req.family.id]
    );
    if (cats.length === 0) {
      return res.status(400).json({ message: 'Kategori tidak ditemukan untuk keluarga ini.' });
    }

    await pool.query(
      `UPDATE transactions
       SET category_id = ?, jenis = ?, nominal = ?, tanggal = ?, catatan = ?, updated_at = UTC_TIMESTAMP(3)
       WHERE id = ? AND family_id = ?`,
      [categoryId, jenis, nominal, tanggal, catatan, id, req.family.id]
    );

    const [rows] = await pool.query(
      `SELECT t.*, c.nama AS nama_kategori, u.nama AS nama_anggota
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE t.id = ? LIMIT 1`,
      [id]
    );

    return res.json({
      message: 'Transaksi berhasil diperbarui.',
      transaction: serializeTransaction(rows[0]),
    });
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/transactions/:id (soft-delete)
router.delete('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id).trim();
    const [existingRows] = await pool.query(
      'SELECT * FROM transactions WHERE id = ? AND family_id = ? AND deleted_at IS NULL LIMIT 1',
      [id, req.family.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Transaksi tidak ditemukan.' });
    }

    const existing = existingRows[0];
    if (req.family.peran !== 'kepala' && existing.user_id !== req.user.id) {
      return res.status(403).json({
        message: 'Anggota keluarga hanya dapat menghapus catatan transaksi miliknya sendiri.',
      });
    }

    await pool.query(
      'UPDATE transactions SET deleted_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND family_id = ?',
      [id, req.family.id]
    );

    return res.json({
      message: 'Transaksi berhasil dihapus.',
      id,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
