const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticateToken, requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, requireSuperAdmin);

function buildLast30DaysSkeleton() {
  const days = [];
  const today = new Date();
  for (let offset = 29; offset >= 0; offset -= 1) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset)
    );
    const isoDate = d.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }).format(d);
    days.push({
      date: isoDate,
      label,
      new_users: 0,
      transaction_count: 0,
    });
  }
  return days;
}

// GET /api/admin/analytics — Statistik agregat saja (tanpa nominal/saldo/catatan keluarga)
router.get('/analytics', async (req, res, next) => {
  try {
    const [[userCountRow]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[familyCountRow]] = await pool.query('SELECT COUNT(*) AS total FROM families');
    const [[txCountRow]] = await pool.query(
      'SELECT COUNT(*) AS total FROM transactions WHERE deleted_at IS NULL'
    );

    const [dailyUsers] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS tanggal, COUNT(*) AS jumlah
       FROM users
       WHERE created_at >= DATE_SUB(UTC_DATE(), INTERVAL 29 DAY)
       GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
       ORDER BY tanggal ASC`
    );

    const [dailyTransactions] = await pool.query(
      `SELECT DATE_FORMAT(updated_at, '%Y-%m-%d') AS tanggal, COUNT(*) AS jumlah
       FROM transactions
       WHERE deleted_at IS NULL
         AND updated_at >= DATE_SUB(UTC_DATE(), INTERVAL 29 DAY)
       GROUP BY DATE_FORMAT(updated_at, '%Y-%m-%d')
       ORDER BY tanggal ASC`
    );

    const trendMap = new Map(buildLast30DaysSkeleton().map((item) => [item.date, item]));
    for (const row of dailyUsers) {
      const entry = trendMap.get(row.tanggal);
      if (entry) entry.new_users = Number(row.jumlah);
    }
    for (const row of dailyTransactions) {
      const entry = trendMap.get(row.tanggal);
      if (entry) entry.transaction_count = Number(row.jumlah);
    }

    return res.json({
      summary: {
        total_users: Number(userCountRow.total || 0),
        total_families: Number(familyCountRow.total || 0),
        total_transactions: Number(txCountRow.total || 0),
      },
      daily_trends: Array.from(trendMap.values()),
    });
  } catch (error) {
    return next(error);
  }
});

// GET /api/admin/users?q= — Daftar pengguna (tanpa password_hash)
router.get('/users', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const conditions = [];
    const params = [];

    if (q) {
      conditions.push('(u.nama LIKE ? OR u.email LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT
         u.id,
         u.nama,
         u.email,
         u.role,
         u.created_at,
         f.nama_keluarga,
         fm.peran AS peran_keluarga
       FROM users u
       LEFT JOIN family_members fm ON fm.user_id = u.id
       LEFT JOIN families f ON f.id = fm.family_id
       ${whereClause}
       ORDER BY u.created_at DESC`,
      params
    );

    return res.json({
      users: rows.map((row) => ({
        id: row.id,
        nama: row.nama,
        email: row.email,
        role: row.role,
        created_at: row.created_at,
        nama_keluarga: row.nama_keluarga || null,
        peran_keluarga: row.peran_keluarga || null,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/admin/users/:id/reset-password — Reset kata sandi pengguna oleh Super Admin
router.post('/users/:id/reset-password', async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: 'ID pengguna tidak valid.' });
    }

    const newPassword = typeof req.body.new_password === 'string' ? req.body.new_password : '';
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Kata sandi baru minimal 6 karakter.' });
    }

    const [users] = await pool.query(
      'SELECT id, nama, email, role FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (users.length === 0) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [
      passwordHash,
      userId,
    ]);

    return res.json({
      message: `Kata sandi untuk ${users[0].nama} (${users[0].email}) berhasil direset.`,
      user: {
        id: users[0].id,
        nama: users[0].nama,
        email: users[0].email,
        role: users[0].role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
