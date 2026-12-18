import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Pencil, Plus, ShieldAlert, Tags, Trash2, X } from 'lucide-react';
import { db } from '../db/dexie';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

export default function CategoriesPage() {
  const { family, isOnline } = useApp();
  const isHead = family?.peran === 'kepala';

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

  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('pengeluaran');
  const [editingId, setEditingId] = useState(null);
  const [editNama, setEditNama] = useState('');
  const [editJenis, setEditJenis] = useState('pengeluaran');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const grouped = useMemo(() => {
    const pemasukan = categories
      .filter((c) => c.jenis === 'pemasukan')
      .sort((a, b) => a.nama.localeCompare(b.nama));
    const pengeluaran = categories
      .filter((c) => c.jenis === 'pengeluaran')
      .sort((a, b) => a.nama.localeCompare(b.nama));
    return { pemasukan, pengeluaran };
  }, [categories]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!isHead) return;
    if (!isOnline) {
      setError('Pengelolaan kategori memerlukan koneksi internet agar ID kategori sinkron dengan server.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ nama, jenis }),
      });
      await db.categories.put(res.category);
      setNama('');
    } catch (err) {
      setError(err.message || 'Gagal menambah kategori.');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (cat) => {
    setEditingId(cat.id);
    setEditNama(cat.nama);
    setEditJenis(cat.jenis);
    setError('');
  };

  const handleSaveEdit = async (catId) => {
    setError('');
    if (!isOnline) {
      setError('Mengubah kategori memerlukan koneksi internet.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest(`/api/categories/${catId}`, {
        method: 'PUT',
        body: JSON.stringify({ nama: editNama, jenis: editJenis }),
      });
      await db.categories.put(res.category);
      setEditingId(null);
    } catch (err) {
      setError(err.message || 'Gagal memperbarui kategori.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat) => {
    setError('');
    if (!isOnline) {
      setError('Menghapus kategori memerlukan koneksi internet.');
      return;
    }
    const ok = window.confirm(`Hapus kategori "${cat.nama}"?`);
    if (!ok) return;

    setBusy(true);
    try {
      await apiRequest(`/api/categories/${cat.id}`, { method: 'DELETE' });
      await db.categories.update(cat.id, {
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      setError(err.message || 'Gagal menghapus kategori.');
    } finally {
      setBusy(false);
    }
  };

  const renderList = (title, items, badgeClass) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
          {items.length} kategori
        </span>
      </div>

      {items.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">Belum ada kategori.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((cat) => (
            <li key={cat.id} className="flex items-center justify-between gap-2 py-2.5">
              {editingId === cat.id ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={editNama}
                    onChange={(e) => setEditNama(e.target.value)}
                    className="min-w-[140px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-teal-600"
                  />
                  <select
                    value={editJenis}
                    onChange={(e) => setEditJenis(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-teal-600"
                  >
                    <option value="pengeluaran">Pengeluaran</option>
                    <option value="pemasukan">Pemasukan</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveEdit(cat.id)}
                    className="rounded-lg bg-teal-700 p-1.5 text-white hover:bg-teal-800"
                    title="Simpan"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Batal"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-sm font-medium text-slate-800">{cat.nama}</span>
                  {isHead && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                        title="Ubah kategori"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(cat)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        title="Hapus kategori"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <Tags className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 sm:text-lg">
            Kategori Transaksi
          </h1>
          <p className="text-xs text-slate-500">
            Pengelompokan pemasukan dan pengeluaran keluarga
          </p>
        </div>
      </div>

      {!isHead && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Anda masuk sebagai <strong>Anggota Keluarga</strong>. Hanya Kepala Keluarga yang
            dapat menambah, mengubah, atau menghapus kategori.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {isHead && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h2 className="mb-3 text-sm font-bold text-slate-900">Tambah Kategori Baru</h2>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Nama kategori (misal: Listrik & Air)"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600"
            />
            <select
              value={jenis}
              onChange={(e) => setJenis(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
            >
              <option value="pengeluaran">Pengeluaran</option>
              <option value="pemasukan">Pemasukan</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {renderList(
          'Kategori Pemasukan',
          grouped.pemasukan,
          'bg-emerald-50 text-emerald-700'
        )}
        {renderList(
          'Kategori Pengeluaran',
          grouped.pengeluaran,
          'bg-rose-50 text-rose-700'
        )}
      </div>
    </div>
  );
}
