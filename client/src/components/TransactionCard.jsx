import { ArrowDownLeft, ArrowUpRight, Clock, Pencil, Trash2 } from 'lucide-react';
import { formatRupiah, formatTanggal } from '../utils/format';

export default function TransactionCard({
  tx,
  categoryName,
  memberName,
  canModify,
  onEdit,
  onDelete,
}) {
  const isIncome = tx.jenis === 'pemasukan';
  const isPending = tx.sync_status === 'pending';

  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-slate-300">
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            isIncome ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
          }`}
        >
          {isIncome ? (
            <ArrowDownLeft className="h-5 w-5" />
          ) : (
            <ArrowUpRight className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-slate-900">
              {categoryName || tx.nama_kategori || 'Tanpa Kategori'}
            </p>
            {isPending && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200"
                title="Belum tersinkron ke server"
              >
                <Clock className="h-2.5 w-2.5" />
                Menunggu
              </span>
            )}
          </div>

          <p className="mt-0.5 text-xs text-slate-500">
            {formatTanggal(tx.tanggal)} &bull; {memberName || tx.nama_anggota || 'Anggota'}
          </p>

          {tx.catatan && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{tx.catatan}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span
          className={`tabular-nums text-sm font-bold ${
            isIncome ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {isIncome ? '+' : '-'}
          {formatRupiah(tx.nominal)}
        </span>

        {canModify && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(tx)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
              title="Ubah transaksi"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(tx)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
              title="Hapus transaksi"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
