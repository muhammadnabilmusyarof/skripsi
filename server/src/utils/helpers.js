const crypto = require('crypto');

const DEFAULT_CATEGORIES = [
  { nama: 'Gaji & Tunjangan', jenis: 'pemasukan' },
  { nama: 'Usaha & Sampingan', jenis: 'pemasukan' },
  { nama: 'Hadiah & Lainnya', jenis: 'pemasukan' },
  { nama: 'Makan & Minum', jenis: 'pengeluaran' },
  { nama: 'Belanja Rumah Tangga', jenis: 'pengeluaran' },
  { nama: 'Tagihan & Utilitas', jenis: 'pengeluaran' },
  { nama: 'Transportasi', jenis: 'pengeluaran' },
  { nama: 'Pendidikan & Kesehatan', jenis: 'pengeluaran' },
  { nama: 'Lainnya', jenis: 'pengeluaran' },
];

function generateInviteCode(length = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

function toMysqlDateTime(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 23).replace('T', ' ');
}

function toIsoString(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function isValidUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function isValidDateString(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

module.exports = {
  DEFAULT_CATEGORIES,
  generateInviteCode,
  toMysqlDateTime,
  toIsoString,
  isValidUuid,
  isValidDateString,
};
