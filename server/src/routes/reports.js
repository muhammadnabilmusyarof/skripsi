const express = require('express');
const pool = require('../config/db');
const { authenticateToken, requireFamily } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, requireFamily);

// GET /api/reports/monthly?bulan=YYYY-MM&user_id=&jenis=&category_id=
router.get('/monthly', async (req, res, next) => {
  try {
    const now = new Date();
    const defaultBulan = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const bulan =
      req.query.bulan && /^\d{4}-\d{2}$/.test(req.query.bulan) ? req.query.bulan : defaultBulan;

    const conditions = [
      't.family_id = ?',
      't.deleted_at IS NULL',
      "DATE_FORMAT(t.tanggal, '%Y-%m') = ?",
    ];
    const params = [req.family.id, bulan];

    if (req.query.user_id) {
      const uid = Number(req.query.user_id);
      if (Number.isInteger(uid) && uid > 0) {
        conditions.push('t.user_id = ?');
        params.push(uid);
      }
    }
    if (req.query.jenis && ['pemasukan', 'pengeluaran'].includes(req.query.jenis)) {
      conditions.push('t.jenis = ?');
      params.push(req.query.jenis);
    }
    if (req.query.category_id) {
      const catId = Number(req.query.category_id);
      if (Number.isInteger(catId) && catId > 0) {
        conditions.push('t.category_id = ?');
        params.push(catId);
      }
    }

    const whereClause = conditions.join(' AND ');

    const [summaryRows] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN t.jenis = 'pemasukan' THEN t.nominal ELSE 0 END), 0) AS total_pemasukan,
         COALESCE(SUM(CASE WHEN t.jenis = 'pengeluaran' THEN t.nominal ELSE 0 END), 0) AS total_pengeluaran,
         COUNT(*) AS jumlah_transaksi
       FROM transactions t
       WHERE ${whereClause}`,
      params
    );

    const [breakdownRows] = await pool.query(
      `SELECT
         t.category_id,
         COALESCE(c.nama, 'Tanpa Kategori') AS nama_kategori,
         t.jenis,
         COALESCE(SUM(t.nominal), 0) AS total,
         COUNT(*) AS jumlah_transaksi
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE ${whereClause}
       GROUP BY t.category_id, c.nama, t.jenis
       ORDER BY t.jenis ASC, total DESC`,
      params
    );

    const totalPemasukan = Number(summaryRows[0].total_pemasukan || 0);
    const totalPengeluaran = Number(summaryRows[0].total_pengeluaran || 0);

    return res.json({
      bulan,
      total_pemasukan: totalPemasukan,
      total_pengeluaran: totalPengeluaran,
      saldo: totalPemasukan - totalPengeluaran,
      jumlah_transaksi: Number(summaryRows[0].jumlah_transaksi || 0),
      rincian_kategori: breakdownRows.map((row) => ({
        category_id: row.category_id,
        nama_kategori: row.nama_kategori,
        jenis: row.jenis,
        total: Number(row.total),
        jumlah_transaksi: Number(row.jumlah_transaksi),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
