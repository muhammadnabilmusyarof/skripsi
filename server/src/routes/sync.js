const express = require('express');
const pool = require('../config/db');
const { authenticateToken, requireFamily } = require('../middleware/auth');
const {
  isValidDateString,
  isValidUuid,
  toIsoString,
  toMysqlDateTime,
} = require('../utils/helpers');

const router = express.Router();

router.use(authenticateToken, requireFamily);

// POST /api/sync/push — Menerima antrean perubahan transaksi dari IndexedDB perangkat klien
router.post('/push', async (req, res, next) => {
  const incomingTransactions = Array.isArray(req.body.transactions) ? req.body.transactions : [];

  if (incomingTransactions.length === 0) {
    return res.json({
      message: 'Tidak ada perubahan untuk disinkronkan.',
      synced_ids: [],
      skipped_ids: [],
      errors: [],
      server_time: new Date().toISOString(),
    });
  }

  const syncedIds = [];
  const skippedIds = [];
  const errors = [];

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    for (const item of incomingTransactions) {
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      const categoryId = Number(item.category_id);
      const jenis = item.jenis;
      const nominal = Number(item.nominal);
      const tanggal = item.tanggal;
      const catatan = typeof item.catatan === 'string' ? item.catatan.trim() : '';
      const updatedAtMysql = toMysqlDateTime(item.updated_at || new Date());
      const deletedAtMysql = item.deleted_at ? toMysqlDateTime(item.deleted_at) : null;

      if (
        !isValidUuid(id) ||
        !Number.isInteger(categoryId) ||
        categoryId <= 0 ||
        !['pemasukan', 'pengeluaran'].includes(jenis) ||
        !Number.isFinite(nominal) ||
        nominal <= 0 ||
        !isValidDateString(tanggal) ||
        !updatedAtMysql
      ) {
        errors.push({ id, reason: 'Data transaksi tidak valid.' });
        continue;
      }

      const [existingRows] = await connection.query(
        'SELECT * FROM transactions WHERE id = ? LIMIT 1',
        [id]
      );

      if (existingRows.length > 0) {
        const existing = existingRows[0];

        if (existing.family_id !== req.family.id) {
          errors.push({ id, reason: 'Transaksi bukan milik keluarga ini.' });
          continue;
        }

        if (req.family.peran !== 'kepala' && existing.user_id !== req.user.id) {
          errors.push({
            id,
            reason: 'Anggota hanya diizinkan mengubah atau menghapus transaksi miliknya sendiri.',
          });
          continue;
        }

        const existingUpdatedMs = new Date(existing.updated_at).getTime();
        const incomingUpdatedMs = new Date(item.updated_at || new Date()).getTime();

        // Strategi Last-Write-Wins berdasarkan updated_at terbaru
        if (incomingUpdatedMs >= existingUpdatedMs) {
          const [catRows] = await connection.query(
            'SELECT id FROM categories WHERE id = ? AND family_id = ? LIMIT 1',
            [categoryId, req.family.id]
          );
          if (catRows.length === 0) {
            errors.push({ id, reason: 'Kategori tidak ditemukan untuk keluarga ini.' });
            continue;
          }

          await connection.query(
            `UPDATE transactions
             SET category_id = ?, jenis = ?, nominal = ?, tanggal = ?, catatan = ?, updated_at = ?, deleted_at = ?
             WHERE id = ? AND family_id = ?`,
            [
              categoryId,
              jenis,
              nominal,
              tanggal,
              catatan,
              updatedAtMysql,
              deletedAtMysql,
              id,
              req.family.id,
            ]
          );
          syncedIds.push(id);
        } else {
          // Versi di server lebih baru; klien akan menerima versi terbaru saat pull
          skippedIds.push(id);
        }
      } else {
        const [catRows] = await connection.query(
          'SELECT id FROM categories WHERE id = ? AND family_id = ? LIMIT 1',
          [categoryId, req.family.id]
        );
        if (catRows.length === 0) {
          errors.push({ id, reason: 'Kategori tidak ditemukan untuk keluarga ini.' });
          continue;
        }

        await connection.query(
          `INSERT INTO transactions
           (id, family_id, user_id, category_id, jenis, nominal, tanggal, catatan, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            req.family.id,
            req.user.id,
            categoryId,
            jenis,
            nominal,
            tanggal,
            catatan,
            updatedAtMysql,
            deletedAtMysql,
          ]
        );
        syncedIds.push(id);
      }
    }

    await connection.commit();

    return res.json({
      message: 'Sinkronisasi push selesai.',
      synced_ids: syncedIds,
      skipped_ids: skippedIds,
      errors,
      server_time: new Date().toISOString(),
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    return next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// GET /api/sync/pull?last_sync=ISO_TIMESTAMP
router.get('/pull', async (req, res, next) => {
  try {
    const rawLastSync = typeof req.query.last_sync === 'string' ? req.query.last_sync.trim() : '';
    const lastSyncMysql = rawLastSync ? toMysqlDateTime(rawLastSync) : null;

    if (rawLastSync && !lastSyncMysql) {
      return res.status(400).json({ message: 'Format parameter last_sync tidak valid.' });
    }

    const serverTime = new Date().toISOString();

    let categoryRows;
    let transactionRows;

    if (lastSyncMysql) {
      [categoryRows] = await pool.query(
        'SELECT * FROM categories WHERE family_id = ? AND updated_at > ? ORDER BY updated_at ASC',
        [req.family.id, lastSyncMysql]
      );
      [transactionRows] = await pool.query(
        `SELECT t.*, c.nama AS nama_kategori, u.nama AS nama_anggota
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ? AND t.updated_at > ?
         ORDER BY t.updated_at ASC`,
        [req.family.id, lastSyncMysql]
      );
    } else {
      [categoryRows] = await pool.query(
        'SELECT * FROM categories WHERE family_id = ? ORDER BY jenis ASC, nama ASC',
        [req.family.id]
      );
      [transactionRows] = await pool.query(
        `SELECT t.*, c.nama AS nama_kategori, u.nama AS nama_anggota
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?
         ORDER BY t.tanggal DESC, t.updated_at DESC`,
        [req.family.id]
      );
    }

    const [memberRows] = await pool.query(
      `SELECT fm.id, fm.family_id, fm.user_id, u.nama, u.email, fm.peran, fm.joined_at
       FROM family_members fm
       INNER JOIN users u ON u.id = fm.user_id
       WHERE fm.family_id = ?
       ORDER BY FIELD(fm.peran, 'kepala', 'anggota'), fm.joined_at ASC`,
      [req.family.id]
    );

    return res.json({
      server_time: serverTime,
      categories: categoryRows.map((row) => ({
        id: row.id,
        family_id: row.family_id,
        nama: row.nama,
        jenis: row.jenis,
        updated_at: toIsoString(row.updated_at),
        deleted_at: toIsoString(row.deleted_at),
      })),
      transactions: transactionRows.map((row) => ({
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
      })),
      members: memberRows,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
