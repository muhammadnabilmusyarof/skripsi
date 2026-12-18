import { NavLink, useNavigate } from 'react-router-dom';
import {
  Archive,
  Download,
  Home,
  LogOut,
  Plus,
  Tags,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import SyncBadge from './SyncBadge';

export default function Layout({ children }) {
  const { user, family, logout, canInstallPwa, promptInstallPwa, syncError } = useApp();
  const navigate = useNavigate();

  const navItems = [
    { to: '/', label: 'Dasbor', icon: Home, end: true },
    { to: '/arsip', label: 'Arsip', icon: Archive },
    { to: '/kategori', label: 'Kategori', icon: Tags },
    { to: '/anggota', label: 'Anggota', icon: Users },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/masuk');
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-10">
      {/* Header Atas */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {family?.nama_keluarga || 'Arsip Keuangan Keluarga'}
              </h1>
              <p className="truncate text-xs text-slate-500">
                {user?.nama} &bull;{' '}
                <span className="font-medium text-teal-700">
                  {family?.peran === 'kepala' ? 'Kepala Keluarga' : 'Anggota Keluarga'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SyncBadge />
            {canInstallPwa && (
              <button
                type="button"
                onClick={promptInstallPwa}
                className="hidden items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100 sm:inline-flex"
                title="Pasang aplikasi ke layar utama"
              >
                <Download className="h-3.5 w-3.5" />
                Pasang
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              title="Keluar akun"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Navigasi Desktop */}
        <nav className="hidden border-t border-slate-100 bg-slate-50/60 md:block">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4">
            <div className="flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'border-teal-700 text-teal-700'
                          : 'border-transparent text-slate-600 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => navigate('/transaksi/baru')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Catat Transaksi
            </button>
          </div>
        </nav>

        {syncError && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-800">
            Catatan sinkronisasi: {syncError}
          </div>
        )}
      </header>

      {/* Konten Utama */}
      <main className="mx-auto max-w-4xl px-4 py-4 sm:py-6">{children}</main>

      {/* Tombol Aksi Tambah Melayang (Mobile) */}
      <button
        type="button"
        onClick={() => navigate('/transaksi/baru')}
        aria-label="Tambah Transaksi"
        className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-white shadow-lg ring-4 ring-white transition hover:bg-teal-800 active:scale-95 md:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Navigasi Bawah (Mobile-First) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                    isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
