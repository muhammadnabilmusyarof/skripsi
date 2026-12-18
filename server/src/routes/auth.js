const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { JWT_SECRET, authenticateToken } = require('../middleware/auth');

const router = express.Router();

async function getUserFamilyData(userId) {
  const [familyRows] = await pool.query(
    `SELECT f.id, f.nama_keluarga, f.kode_undangan, f.owner_user_id, f.created_at, fm.peran, fm.joined_at
     FROM family_members fm
     INNER JOIN families f ON f.id = fm.family_id
     WHERE fm.user_id = ?
     LIMIT 1`,
    [userId]
  );

  if (familyRows.length === 0) {
    return { family: null, members: [] };
  }

  const family = familyRows[0];
  const [members] = await pool.query(
    `SELECT fm.id, fm.family_id, fm.user_id, u.nama, u.email, fm.peran, fm.joined_at
     FROM family_members fm
     INNER JOIN users u ON u.id = fm.user_id
     WHERE fm.family_id = ?
     ORDER BY FIELD(fm.peran, 'kepala', 'anggota'), fm.joined_at ASC`,
    [family.id]
  );

  return { family, members };
}

function signToken(user) {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role || 'user' },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!nama || !email || !password) {
      return res.status(400).json({ message: 'Nama, email, dan kata sandi wajib diisi.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Kata sandi minimal 6 karakter.' });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Email sudah terdaftar. Silakan masuk.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (nama, email, password_hash) VALUES (?, ?, ?)',
      [nama, email, passwordHash]
    );

    const user = { id: result.insertId, nama, email, role: 'user' };
    const token = signToken(user);

    return res.status(201).json({
      message: 'Registrasi berhasil.',
      token,
      user,
      family: null,
      members: [],
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ message: 'Email dan kata sandi wajib diisi.' });
    }

    const [rows] = await pool.query(
      'SELECT id, nama, email, password_hash, role FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Email atau kata sandi salah.' });
    }

    const userRow = rows[0];
    const isMatch = await bcrypt.compare(password, userRow.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Email atau kata sandi salah.' });
    }

    const user = {
      id: userRow.id,
      nama: userRow.nama,
      email: userRow.email,
      role: userRow.role || 'user',
    };
    const token = signToken(user);
    const { family, members } = await getUserFamilyData(user.id);

    return res.json({
      message: 'Login berhasil.',
      token,
      user,
      family,
      members,
    });
  } catch (error) {
    return next(error);
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const { family, members } = await getUserFamilyData(req.user.id);
    return res.json({
      user: req.user,
      family,
      members,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
