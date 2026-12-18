import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Filter, PieChart, RotateCcw } from 'lucide-react';
import { db } from '../db/dexie';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { deleteTransactionOfflineFirst } from '../services/sync';
import { formatBulanLabel, formatRupiah, getCurrentMonthString } from '../utils/format';
import TransactionCard from '../components/TransactionCard';

export default function ArchiveReportPage() {
  const { user, family, isOnline, pendingCount } = useApp();
  const navigate = useNavigate();

  const [periodMode, setPeriodMode] = useState('month'); // 'month' | 'range' | 'all'
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthString());
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterUserId, setFilterUserId] = useState('');
  const [serverReport, setServerReport] = useState(null);
  const [actionError, setActionError] = useState('');

  const allTransactions = useLiveQuery(
    () =>
      family?.id
        ? db.transactions
            .where('family_id')
            .equals(family.id)
            .filter((tx) => !tx.deleted_at)
            .toArray()
        : [],
    [family?.id],
    []
  );

  const categories = useLiveQuery(
    () =>
      family?.id
        ? db.categories.where('family_id').equals(family.id).toArray()
        : [],
    [family?.id],
    []
  );

  const members = useLiveQuery(
    () => (family?.id ? db.members.where('family_id').equals(family.id).toArray() : []),
    [family?.id],
    []
  );

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.deleted_at)
        .sort((a, b) => a.jenis.localeCompare(b.jenis) || a.nama.localeCompare(b.nama)),
    [categories]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.nama])),
    [categories]
  );
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.user_id, m.nama])),
    [members]
  );

  // Ambil rekap bulanan dari endpoint server saat online & mode bulan
  useEffect(() => {
    let cancelled = false;
    async function loadServerReport() {
      if (!isOnline || periodMode !== 'month' || pendingCount > 0 || !family?.id) {
        setServerReport(null);
        return;
      }
      try {
        const params = new URLSearchParams({ bulan: selectedMonth });
        if (filterJenis) params.set('jenis', filterJenis);
        if (filterCategoryId) params.set('category_id', filterCategoryId);
        if (filterUserId) params.set('user_id', filterUserId);
        const data = await apiRequest(`/api/reports/monthly?${params.toString()}`, {
          method: 'GET',
        });
        if (!cancelled) {
          setServerReport(data);
        }
      } catch {
        if (!cancelled) {
          setServerReport(null);
        }
      }
    }
    loadServerReport();
    return () => {
      cancelled = true;
    };
  }, [
    isOnline,
    periodMode,
    selectedMonth,
    filterJenis,
    filterCategoryId,
    filterUserId,
    pendingCount,
    family?.id,
  ]);

  const filteredTransactions = useMemo(() => {
    return allTransactions
      .filter((tx) => {
        if (periodMode === 'month' && selectedMonth) {
          if (!String(tx.tanggal).startsWith(selectedMonth)) return false;
        }
        if (periodMode === 'range') {
          if (startDate && tx.tanggal < startDate) return false;
          if (endDate && tx.tanggal > endDate) return false;
        }
        if (filterJenis && tx.jenis !== filterJenis) return false;
        if (filterCategoryId && String(tx.category_id) !== String(filterCategoryId)) {
          return false;
        }
        if (filterUserId && String(tx.user_id) !== String(filterUserId)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
        return String(b.updated_at).localeCompare(String(a.updated_at));
      });
  }, [
    allTransactions,
    periodMode,
    selectedMonth,
    startDate,
    endDate,
    filterJenis,
    filterCategoryId,
    filterUserId,
  ]);

  // Hitung rekap lokal dari IndexedDB (dipakai saat offline, mode non-bulan, atau ada perubahan pending)
  const localRecap = useMemo(() => {
    let totalPemasukan = 0;
    let totalPengeluaran = 0;
    const catTotals = new Map();

    for (const tx of filteredTransactions) {
      const amount = Number(tx.nominal || 0);
      if (tx.jenis === 'pemasukan') {
        totalPemasukan += amount;
      } else {
        totalPengeluaran += amount;
      }

      const key = `${tx.category_id}:${tx.jenis}`;
      const existing = catTotals.get(key) || {
        category_id: tx.category_id,
        nama_kategori: categoryMap.get(tx.category_id) || tx.nama_kategori || 'Tanpa Kategori',
        jenis: tx.jenis,
        total: 0,
        jumlah_transaksi: 0,
      };
      existing.total += amount;
      existing.jumlah_transaksi += 1;
      catTotals.set(key, existing);
    }

    const rincian = Array.from(catTotals.values()).sort(
      (a, b) => a.jenis.localeCompare(b.jenis) || b.total - a.total
    );

    return {
      total_pemasukan: totalPemasukan,
      total_pengeluaran: totalPengeluaran,
      saldo: totalPemasukan - totalPengeluaran,
      jumlah_transaksi: filteredTransactions.length,
      rincian_kategori: rincian,
    };
  }, [filteredTransactions, categoryMap]);

  const recap = serverReport && periodMode === 'month' && pendingCount === 0 ? serverReport : localRecap;

  const resetFilters = () => {
    setPeriodMode('month');
    setSelectedMonth(getCurrentMonthString());
    setStartDate('');
    setEndDate('');
    setFilterJenis('');
    setFilterCategoryId('');
    setFilterUserId('');
  };

  const canModifyTx = (tx) => {
    if (!family || !user) return false;
    return family.peran === 'kepala' || tx.user_id === user.id;
  };

  const handleDelete = async (tx) => {
    setActionError('');
    if (!canModifyTx(tx)) {
      setActionError('Anggota keluarga hanya dapat menghapus transaksi miliknya sendiri.');
      return;
    }
    const ok = window.confirm('Hapus catatan transaksi ini dari arsip?');
    if (!ok) return;
    await deleteTransactionOfflineFirst(tx.id);
  };

  return (
    <div className="space-y-5">
      {/* Filter Riwayat */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-teal-700" />
            <h1 className="text-sm font-bold text-slate-900 sm:text-base">
              Filter Arsip &amp; Rekap
            </h1>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Mode Periode */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Mode Periode
            </label>
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
            >
              <option value="month">Per Bulan</option>
              <option value="range">Rentang Tanggal</option>
              <option value="all">Semua Waktu</option>
            </select>
          </div>

          {/* Input Periode */}
          {periodMode === 'month' && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Pilih Bulan
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-teal-600"
              />
            </div>
          )}

          {periodMode === 'range' && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-teal-600"
                />
              </div>
            </>
          )}

          {/* Filter Jenis */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Jenis
            </label>
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
            >
              <option value="">Semua Jenis</option>
              <option value="pemasukan">Pemasukan</option>
              <option value="pengeluaran">Pengeluaran</option>
            </select>
          </div>

          {/* Filter Kategori */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Kategori
            </label>
            <select
              value={filterCategoryId}
              onChange={(e) => setFilterCategoryId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
            >
              <option value="">Semua Kategori</option>
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nama} ({cat.jenis})
                </option>
              ))}
            </select>
          </div>

          {/* Filter Anggota */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Anggota Keluarga
            </label>
            <select
              value={filterUserId}
              onChange={(e) => setFilterUserId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
            >
              <option value="">Semua Anggota</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.nama}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Rekap Bulanan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              {periodMode === 'month'
                ? `Rekap Bulanan (${formatBulanLabel(selectedMonth)})`
                : 'Ringkasan Arsip Terfilter'}
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {recap.jumlah_transaksi} transaksi
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-emerald-50 p-3.5 ring-1 ring-inset ring-emerald-200">
            <p className="text-xs font-medium text-emerald-800">Total Pemasukan</p>
            <p className="mt-1 tabular-nums text-base font-bold text-emerald-700">
              {formatRupiah(recap.total_pemasukan)}
            </p>
          </div>
          <div className="rounded-xl bg-rose-50 p-3.5 ring-1 ring-inset ring-rose-200">
            <p className="text-xs font-medium text-rose-800">Total Pengeluaran</p>
            <p className="mt-1 tabular-nums text-base font-bold text-rose-700">
              {formatRupiah(recap.total_pengeluaran)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-100 p-3.5 ring-1 ring-inset ring-slate-200">
            <p className="text-xs font-medium text-slate-700">Saldo</p>
            <p
              className={`mt-1 tabular-nums text-base font-bold ${
                recap.saldo >= 0 ? 'text-teal-800' : 'text-rose-700'
              }`}
            >
              {formatRupiah(recap.saldo)}
            </p>
          </div>
        </div>

        {/* Rincian per Kategori */}
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            Rincian per Kategori
          </h3>
          {recap.rincian_kategori.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-400">
              Tidak ada rincian kategori pada periode/filter ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recap.rincian_kategori.map((item) => {
                const baseTotal =
                  item.jenis === 'pemasukan'
                    ? recap.total_pemasukan
                    : recap.total_pengeluaran;
                const pct =
                  baseTotal > 0 ? Math.min(100, Math.round((item.total / baseTotal) * 100)) : 0;
                const isIncome = item.jenis === 'pemasukan';
                return (
                  <div
                    key={`${item.category_id}-${item.jenis}`}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full ${
                            isIncome ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        <span className="font-semibold text-slate-800">
                          {item.nama_kategori}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          ({item.jumlah_transaksi}x)
                        </span>
                      </div>
                      <span
                        className={`tabular-nums font-bold ${
                          isIncome ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatRupiah(item.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          isIncome ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* Daftar Riwayat Transaksi */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-slate-900 sm:text-base">
          Riwayat Transaksi ({filteredTransactions.length})
        </h2>

        {filteredTransactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            Tidak ada transaksi yang cocok dengan filter saat ini.
          </div>
        ) : (
          filteredTransactions.map((tx) => (
            <TransactionCard
              key={tx.id}
              tx={tx}
              categoryName={categoryMap.get(tx.category_id)}
              memberName={memberMap.get(tx.user_id)}
              canModify={canModifyTx(tx)}
              onEdit={(item) => navigate(`/transaksi/${item.id}/ubah`)}
              onDelete={handleDelete}
            />
          ))
        )}
      </section>
    </div>
  );
}
