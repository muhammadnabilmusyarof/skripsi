import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Activity,
  Home,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';
import { formatTanggal } from '../utils/format';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

export default function AdminDashboardPage() {
  const { user, logout } = useApp();
  const navigate = useNavigate();

  const [analytics, setAnalytics] = useState({
    summary: { total_users: 0, total_families: 0, total_transactions: 0 },
    daily_trends: [],
  });
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // State modal reset password
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    const data = await apiRequest('/api/admin/analytics', { method: 'GET' });
    setAnalytics(data);
  }, []);

  const fetchUsers = useCallback(async (q = '') => {
    setUsersLoading(true);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const data = await apiRequest(`/api/admin/users${qs}`, { method: 'GET' });
      setUsers(data.users || []);
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([fetchAnalytics(), fetchUsers(searchQuery)]);
    } catch (err) {
      setError(err.message || 'Gagal memuat data Super Admin.');
    } finally {
      setLoading(false);
    }
  }, [fetchAnalytics, fetchUsers, searchQuery]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers(searchQuery).catch((err) =>
        setError(err.message || 'Gagal mencari pengguna.')
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, fetchUsers]);

  const handleLogout = async () => {
    await logout();
    navigate('/masuk', { replace: true });
  };

  const openResetModal = (targetUser) => {
    setResetTarget(targetUser);
    setNewPassword('');
    setResetError('');
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    if (newPassword.length < 6) {
      setResetError('Kata sandi baru minimal 6 karakter.');
      return;
    }

    setResetting(true);
    try {
      const res = await apiRequest(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: newPassword }),
      });
      setSuccessMsg(res.message || 'Kata sandi berhasil direset.');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setResetError(err.message || 'Gagal mereset kata sandi.');
    } finally {
      setResetting(false);
    }
  };

  const chartData = useMemo(() => {
    const labels = analytics.daily_trends.map((d) => d.label);
    return {
      labels,
      datasets: [
        {
          label: 'Aktivitas Transaksi',
          data: analytics.daily_trends.map((d) => d.transaction_count),
          backgroundColor: 'rgba(15, 118, 110, 0.8)',
          borderColor: 'rgba(15, 118, 110, 1)',
          borderRadius: 4,
        },
        {
          label: 'Pengguna Baru',
          data: analytics.daily_trends.map((d) => d.new_users),
          backgroundColor: 'rgba(245, 158, 11, 0.85)',
          borderColor: 'rgba(245, 158, 11, 1)',
          borderRadius: 4,
        },
      ],
    };
  }, [analytics.daily_trends]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { boxWidth: 12, font: { size: 12 } },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 10, font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          ticks: { precision: 0, font: { size: 11 } },
        },
      },
    }),
    []
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Header Super Admin */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                Panel Super Admin
              </h1>
              <p className="truncate text-xs text-slate-500">
                {user?.email} &bull; Statistik Agregat &amp; Dukungan Pengguna
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <span>{successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg('')}
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 1. Kartu Ringkasan (KPI) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Pengguna
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 tabular-nums text-3xl font-bold text-slate-900">
              {analytics.summary.total_users}
            </p>
            <p className="mt-1 text-xs text-slate-500">Akun terdaftar pada sistem</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Keluarga
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Home className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 tabular-nums text-3xl font-bold text-slate-900">
              {analytics.summary.total_families}
            </p>
            <p className="mt-1 text-xs text-slate-500">Ruang arsip keluarga aktif</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Transaksi
              </p>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Activity className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 tabular-nums text-3xl font-bold text-slate-900">
              {analytics.summary.total_transactions}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Jumlah catatan (tanpa rincian nominal)
            </p>
          </div>
        </section>

        {/* 2. Grafik Analisis Aplikasi */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Grafik Aktivitas Aplikasi (30 Hari Terakhir)
              </h2>
              <p className="text-xs text-slate-500">
                Visualisasi tren jumlah transaksi dan pertumbuhan pengguna baru secara agregat
              </p>
            </div>
          </div>
          <div className="h-64 w-full sm:h-72">
            <Bar data={chartData} options={chartOptions} />
          </div>
        </section>

        {/* 3. Manajemen Reset Password */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Manajemen Reset Password Pengguna
              </h2>
              <p className="text-xs text-slate-500">
                Bantu pengguna yang lupa kata sandi tanpa mengakses data transaksi keuangan
                mereka
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau email..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          {usersLoading && users.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Memuat daftar pengguna...</p>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Tidak ada pengguna yang cocok dengan pencarian.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Nama</th>
                    <th className="py-2.5 pr-3 font-semibold">Email</th>
                    <th className="py-2.5 pr-3 font-semibold">Peran Akun</th>
                    <th className="py-2.5 pr-3 font-semibold">Keluarga</th>
                    <th className="py-2.5 pr-3 font-semibold">Terdaftar</th>
                    <th className="py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-semibold text-slate-900">{u.nama}</td>
                      <td className="py-3 pr-3 text-slate-600">{u.email}</td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.role === 'super_admin'
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {u.role === 'super_admin' ? 'Super Admin' : 'Pengguna'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-slate-600">
                        {u.nama_keluarga ? (
                          <span>
                            {u.nama_keluarga}{' '}
                            <span className="text-[11px] text-slate-400">
                              ({u.peran_keluarga})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum bergabung</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-500">
                        {formatTanggal(u.created_at)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openResetModal(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-teal-600 hover:text-teal-700"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Reset Password
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Modal Reset Password */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Reset Kata Sandi</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pengguna: <strong>{resetTarget.nama}</strong> ({resetTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {resetError && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {resetError}
              </div>
            )}

            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Kata Sandi Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoFocus
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {resetting ? 'Menyimpan...' : 'Simpan Password Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
