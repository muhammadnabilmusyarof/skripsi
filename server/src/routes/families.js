const express = require('express');
const pool = require('../config/db');
const { authenticateToken, requireFamily } = require('../middleware/auth');
const { DEFAULT_CATEGORIES, generateInviteCode } = require('../utils/helpers');

const router = express.Router();

async function fetchFamilyMembers(familyId, db = pool) {
  const [members] = await db.query(
    `SELECT fm.id, fm.family_id, fm.user_id, u.nama, u.email, fm.peran, fm.joined_at
     FROM family_members fm
     INNER JOIN users u ON u.id = fm.user_id
     WHERE fm.family_id = ?
     ORDER BY FIELD(fm.peran, 'kepala', 'anggota'), fm.joined_at ASC`,
    [familyId]
  );
  return members;
}

// GET /api/families — Melihat info keluarga & daftar anggota keluarga saat ini
router.get('/', authenticateToken, requireFamily, async (req, res, next) => {
  try {
    const members = await fetchFamilyMembers(req.family.id);
    return res.json({
      family: req.family,
      members,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/families — Membuat keluarga baru (pengguna menjadi Kepala Keluarga) dan mengembalikan daftar anggota
router.post('/', authenticateToken, async (req, res, next) => {
  const namaKeluarga =
    typeof req.body.nama_keluarga === 'string' ? req.body.nama_keluarga.trim() : '';

  if (!namaKeluarga) {
    return res.status(400).json({ message: 'Nama keluarga wajib diisi.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingMembership] = await connection.query(
      'SELECT id FROM family_members WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    if (existingMembership.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        message: 'Anda sudah tergabung dalam sebuah keluarga.',
      });
    }

    let kodeUndangan = generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [dup] = await connection.query(
        'SELECT id FROM families WHERE kode_undangan = ? LIMIT 1',
        [kodeUndangan]
      );
      if (dup.length === 0) break;
      kodeUndangan = generateInviteCode();
    }

    const [familyResult] = await connection.query(
      'INSERT INTO families (nama_keluarga, kode_undangan, owner_user_id) VALUES (?, ?, ?)',
      [namaKeluarga, kodeUndangan, req.user.id]
    );
    const familyId = familyResult.insertId;

    await connection.query(
      "INSERT INTO family_members (family_id, user_id, peran) VALUES (?, ?, 'kepala')",
      [familyId, req.user.id]
    );

    const categoryValues = DEFAULT_CATEGORIES.map((cat) => [
      familyId,
      cat.nama,
      cat.jenis,
    ]);
    await connection.query(
      'INSERT INTO categories (family_id, nama, jenis) VALUES ?',
      [categoryValues]
    );

    await connection.commit();

    const [familyRows] = await pool.query(
      `SELECT f.id, f.nama_keluarga, f.kode_undangan, f.owner_user_id, f.created_at, fm.peran, fm.joined_at
       FROM families f
       INNER JOIN family_members fm ON fm.family_id = f.id AND fm.user_id = ?
       WHERE f.id = ?
       LIMIT 1`,
      [req.user.id, familyId]
    );
    const members = await fetchFamilyMembers(familyId);

    return res.status(201).json({
      message: 'Keluarga berhasil dibuat.',
      family: familyRows[0],
      members,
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

// POST /api/families/join — Bergabung dengan keluarga memakai kode_undangan
router.post('/join', authenticateToken, async (req, res, next) => {
  const kodeUndangan =
    typeof req.body.kode_undangan === 'string'
      ? req.body.kode_undangan.trim().toUpperCase()
      : '';

  if (!kodeUndangan) {
    return res.status(400).json({ message: 'Kode undangan wajib diisi.' });
  }

  try {
    const [existingMembership] = await pool.query(
      'SELECT id FROM family_members WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    if (existingMembership.length > 0) {
      return res.status(409).json({
        message: 'Anda sudah tergabung dalam sebuah keluarga.',
      });
    }

    const [families] = await pool.query(
      'SELECT id, nama_keluarga, kode_undangan, owner_user_id, created_at FROM families WHERE kode_undangan = ? LIMIT 1',
      [kodeUndangan]
    );
    if (families.length === 0) {
      return res.status(404).json({ message: 'Kode undangan tidak ditemukan.' });
    }

    const targetFamily = families[0];
    await pool.query(
      "INSERT INTO family_members (family_id, user_id, peran) VALUES (?, ?, 'anggota')",
      [targetFamily.id, req.user.id]
    );

    const [familyRows] = await pool.query(
      `SELECT f.id, f.nama_keluarga, f.kode_undangan, f.owner_user_id, f.created_at, fm.peran, fm.joined_at
       FROM families f
       INNER JOIN family_members fm ON fm.family_id = f.id AND fm.user_id = ?
       WHERE f.id = ?
       LIMIT 1`,
      [req.user.id, targetFamily.id]
    );
    const members = await fetchFamilyMembers(targetFamily.id);

    return res.status(200).json({
      message: `Berhasil bergabung ke keluarga ${targetFamily.nama_keluarga}.`,
      family: familyRows[0],
      members,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
