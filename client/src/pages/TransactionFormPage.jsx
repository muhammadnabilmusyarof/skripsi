import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Save } from 'lucide-react';
import { db } from '../db/dexie';
import { useApp } from '../context/AppContext';
import { saveTransactionOfflineFirst } from '../services/sync';
import { formatRupiah, getTodayDateString } from '../utils/format';

export default function TransactionFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user, family } = useApp();

  const existingTx = useLiveQuery(
    () => (id ? db.transactions.get(id) : undefined),
    [id],
    undefined
  );

  const categories = useLiveQuery(
    () =>
      family?.id
        ? db.categories
            .where('family_id')
            .equals(family.id)
            .filter((c) => !c.deleted_at)
            .toArray()
        : [],
    [family?.id],
    []
  );

  const [jenis, setJenis] = useState('pengeluaran');
  const [tanggal, setTanggal] = useState(getTodayDateString());
  const [categoryId, setCategoryId] = useState('');
  const [nominal, setNominal] = useState('');
  const [catatan, setCatatan] = useState('');
  const [initialized, setInitialized] = useState(!isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEdit && existingTx && !initialized) {
      setJenis(existingTx.jenis);
      setTanggal(existingTx.tanggal);
      setCategoryId(String(existingTx.category_id));
      setNominal(String(existingTx.nominal));
      setCatatan(existingTx.catatan || '');
      setInitialized(true);
    }
  }, [isEdit, existingTx, initialized]);

  const filteredCategories = useMemo(
    () =>
      categories
        .filter((c) => c.jenis === jenis)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [categories, jenis]
  );

  useEffect(() => {
    if (filteredCategories.length === 0) return;
    const stillValid = filteredCategories.some((c) => String(c.id) === String(categoryId));
    if (!stillValid) {
      setCategoryId(String(filteredCategories[0].id));
    }
  }, [filteredCategories, categoryId]);

  const permissionDenied =
    isEdit &&
    existingTx &&
    family?.peran !== 'kepala' &&
    existingTx.user_id !== user?.id;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (permissionDenied) {
      setError('Anggota keluarga hanya dapat mengubah transaksi miliknya sendiri.');
      return;
    }

    const numericNominal = Number(nominal);
    if (!Number.isFinite(numericNominal) || numericNominal <= 0) {
      setError('Nominal harus berupa angka lebih besar dari 0.');
      return;
    }

    const selectedCategory = categories.find((c) => String(c.id) === String(categoryId));
    if (!selectedCategory) {
      setError('Silakan pilih kategori terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      await saveTransactionOfflineFirst({
        id: isEdit ? id : undefined,
        familyId: family.id,
        user,
        category: selectedCategory,
        jenis,
        nominal: numericNominal,
        tanggal,
        catatan,
      });
      navigate(-1);
    } catch (err) {
      setError(err.message || 'Gagal menyimpan transaksi.');
      setSaving(false);
    }
  };

  if (isEdit && existingTx === undefined) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Memuat data transaksi...
      </div>
    );
  }

  if (isEdit && existingTx === null) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
        Transaksi tidak ditemukan.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {isEdit ? 'Ubah Transaksi' : 'Tambah Transaksi'}
          </h1>
          <p className="text-xs text-slate-500">
            Tersimpan ke perangkat secara instan &amp; disinkronkan otomatis
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        {permissionDenied && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            Anda hanya diizinkan mengubah catatan transaksi milik Anda sendiri.
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Pilihan Jenis */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Jenis Transaksi
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setJenis('pengeluaran')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                jenis === 'pengeluaran'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => setJenis('pemasukan')}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                jenis === 'pemasukan'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pemasukan
            </button>
          </div>
        </div>

        {/* Tanggal */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Tanggal
          </label>
          <input
            type="date"
            required
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {/* Kategori */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Kategori
          </label>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          >
            {filteredCategories.length === 0 ? (
              <option value="">Belum ada kategori {jenis}</option>
            ) : (
              filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nama}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Nominal */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">Nominal (Rp)</label>
            {nominal && Number(nominal) > 0 && (
              <span className="tabular-nums text-xs font-semibold text-teal-700">
                {formatRupiah(nominal)}
              </span>
            )}
          </div>
          <input
            type="number"
            required
            min="1"
            step="any"
            inputMode="numeric"
            value={nominal}
            onChange={(e) => setNominal(e.target.value)}
            placeholder="Contoh: 50000"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 tabular-nums text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {/* Catatan */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Catatan (Opsional)
          </label>
          <textarea
            rows={3}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Contoh: Belanja sayur dan kebutuhan dapur"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <button
          type="submit"
          disabled={saving || permissionDenied || filteredCategories.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
      </form>
    </div>
  );
}
