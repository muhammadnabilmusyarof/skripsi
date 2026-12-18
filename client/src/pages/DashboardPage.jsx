import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  RefreshCw,
  Tags,
  Users,
} from 'lucide-react';
import { db } from '../db/dexie';
import { useApp } from '../context/AppContext';
import { deleteTransactionOfflineFirst } from '../services/sync';
import { formatBulanLabel, formatRupiah, getCurrentMonthString } from '../utils/format';
import TransactionCard from '../components/TransactionCard';

export default function DashboardPage() {
  const { user, family, syncNow, isOnline, isSyncing, pendingCount } = useApp();
  const navigate = useNavigate();
  const [actionError, setActionError] = useState('');

  const currentMonth = getCurrentMonthString();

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

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.nama])),
    [categories]
  );
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.user_id, m.nama])),
    [members]
  );

  const { totalPemasukan, totalPengeluaran, saldo, recentTransactions } = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of allTransactions) {
      if (String(tx.tanggal).startsWith(currentMonth)) {
        if (tx.jenis === 'pemasukan') {
          income += Number(tx.nominal || 0);
        } else {
          expense += Number(tx.nominal || 0);
        }
      }
    }

    const sorted = [...allTransactions].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return String(b.updated_at).localeCompare(String(a.updated_at));
    });

    return {
      totalPemasukan: income,
      totalPengeluaran: expense,
      saldo: income - expense,
      recentTransactions: sorted.slice(0, 8),
    };
  }, [allTransactions, currentMonth]);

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
    const ok = window.confirm('Hapus catatan transaksi ini?');
    if (!ok) return;
    await deleteTransactionOfflineFirst(tx.id);
  };

  return (
    <div className="space-y-5">
      {/* Kartu Ringkasan Bulan Berjalan */}
      <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-emerald-800 p-5 text-white shadow-md">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-teal-100">
              Saldo Bulan {formatBulanLabel(currentMonth)}
            </p>
            <p className="mt-1 tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
              {formatRupiah(saldo)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => syncNow()}
            disabled={!isOnline || isSyncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Sinkronkan
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="flex items-center gap-1.5 text-xs text-teal-100">
              <ArrowDownLeft className="h-4 w-4 text-emerald-300" />
              <span>Pemasukan</span>
            </div>
            <p className="mt-1 tabular-nums text-base font-bold text-white sm:text-lg">
              {formatRupiah(totalPemasukan)}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="flex items-center gap-1.5 text-xs text-teal-100">
              <ArrowUpRight className="h-4 w-4 text-rose-300" />
              <span>Pengeluaran</span>
            </div>
            <p className="mt-1 tabular-nums text-base font-bold text-white sm:text-lg">
              {formatRupiah(totalPengeluaran)}
            </p>
          </div>
        </div>

        {pendingCount > 0 && (
          <p className="mt-3 text-[11px] text-amber-200">
            Ada {pendingCount} perubahan lokal menunggu dikirim ke server.
          </p>
        )}
      </section>

      {/* Navigasi Cepat */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate('/transaksi/baru')}
          className="flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-3 text-left transition hover:bg-teal-100"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Plus className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-teal-900">Catat Baru</p>
            <p className="text-[11px] text-teal-700">Tambah transaksi</p>
          </div>
        </button>

        <Link
          to="/arsip"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Archive className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Arsip &amp; Rekap</p>
            <p className="text-[11px] text-slate-500">Filter &amp; bulanan</p>
          </div>
        </Link>

        <Link
          to="/kategori"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Tags className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Kategori</p>
            <p className="text-[11px] text-slate-500">
              {family?.peran === 'kepala' ? 'Kelola kategori' : 'Lihat kategori'}
            </p>
          </div>
        </Link>

        <Link
          to="/anggota"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Anggota</p>
            <p className="text-[11px] text-slate-500">{members.length} anggota</p>
          </div>
        </Link>
      </section>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      )}

      {/* Daftar Transaksi Terbaru */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            Transaksi Terbaru
          </h2>
          <Link
            to="/arsip"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            Lihat Semua &rarr;
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-600">
              Belum ada catatan transaksi keluarga.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Tekan tombol + untuk mulai mencatat pemasukan atau pengeluaran.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentTransactions.map((tx) => (
              <TransactionCard
                key={tx.id}
                tx={tx}
                categoryName={categoryMap.get(tx.category_id)}
                memberName={memberMap.get(tx.user_id)}
                canModify={canModifyTx(tx)}
                onEdit={(item) => navigate(`/transaksi/${item.id}/ubah`)}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
