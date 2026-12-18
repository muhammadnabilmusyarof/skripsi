const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'rahasia_dev_arsip_keuangan';

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Token autentikasi diperlukan.' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const [rows] = await pool.query(
      'SELECT id, nama, email, role, created_at FROM users WHERE id = ? LIMIT 1',
      [payload.userId]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Pengguna tidak ditemukan.' });
    }
    req.user = rows[0];
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Token tidak valid atau telah kedaluwarsa.' });
  }
}

async function requireFamily(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT f.id, f.nama_keluarga, f.kode_undangan, f.owner_user_id, f.created_at, fm.peran, fm.joined_at
       FROM family_members fm
       INNER JOIN families f ON f.id = fm.family_id
       WHERE fm.user_id = ?
       LIMIT 1`,
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(403).json({
        message: 'Anda belum tergabung dalam keluarga mana pun. Silakan buat atau gabung keluarga terlebih dahulu.',
      });
    }
    req.family = rows[0];
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireHead(req, res, next) {
  if (!req.family || req.family.peran !== 'kepala') {
    return res.status(403).json({
      message: 'Akses ditolak. Fitur ini hanya dapat dilakukan oleh Kepala Keluarga.',
    });
  }
  return next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'super_admin') {
    return res.status(403).json({
      message: 'Akses ditolak. Halaman ini hanya dapat diakses oleh Super Admin.',
    });
  }
  return next();
}

module.exports = {
  JWT_SECRET,
  authenticateToken,
  requireFamily,
  requireHead,
  requireSuperAdmin,
};
