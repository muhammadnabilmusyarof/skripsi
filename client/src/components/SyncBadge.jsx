import { CheckCircle2, Clock, RefreshCw, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function SyncBadge() {
  const { syncStatus, pendingCount, syncNow, isOnline } = useApp();

  if (syncStatus === 'offline') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200"
        title="Perangkat sedang luring. Perubahan disimpan lokal di IndexedDB."
      >
        <WifiOff className="h-3.5 w-3.5" />
        Luring{pendingCount > 0 ? ` (${pendingCount})` : ''}
      </span>
    );
  }

  if (syncStatus === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-200">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        Menyinkronkan
      </span>
    );
  }

  if (syncStatus === 'pending') {
    return (
      <button
        type="button"
        onClick={() => syncNow()}
        disabled={!isOnline}
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100"
        title="Ketuk untuk menyinkronkan antrean perubahan sekarang"
      >
        <Clock className="h-3.5 w-3.5" />
        Menunggu ({pendingCount})
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => syncNow()}
      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100"
      title="Data tersinkron dengan server. Ketuk untuk periksa pembaruan."
    >
      <CheckCircle2 className="h-3.5 w-3.5" />
      Tersinkron
    </button>
  );
}
