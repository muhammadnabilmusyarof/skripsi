import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, UserPlus, Users, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

export default function AuthFamilyPage() {
  const { user, family, loginSuccess, setFamilySession, logout, isOnline } = useApp();
  const navigate = useNavigate();

  // Mode Auth: 'login' | 'register'
  const [authMode, setAuthMode] = useState('login');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Mode Setup Keluarga: 'create' | 'join'
  const [familyMode, setFamilyMode] = useState('create');
  const [namaKeluarga, setNamaKeluarga] = useState('');
  const [kodeUndangan, setKodeUndangan] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('Masuk atau daftar akun memerlukan koneksi internet.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        authMode === 'login' ? { email, password } : { nama, email, password };

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      await loginSuccess(data);
      if (data.user?.role === 'super_admin') {
        navigate('/admin', { replace: true });
      } else if (data.family) {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Gagal memproses autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleFamilySubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('Pengaturan keluarga memerlukan koneksi internet.');
      return;
    }

    setLoading(true);
    try {
      if (familyMode === 'create') {
        const data = await apiRequest('/api/families', {
          method: 'POST',
          body: JSON.stringify({ nama_keluarga: namaKeluarga }),
        });
        await setFamilySession(data.family, data.members || []);
      } else {
        const data = await apiRequest('/api/families/join', {
          method: 'POST',
          body: JSON.stringify({ kode_undangan: kodeUndangan }),
        });
        await setFamilySession(data.family, data.members || []);
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal mengatur keluarga.');
    } finally {
      setLoading(false);
    }
  };

  // Jika pengguna sudah masuk tapi belum tergabung dalam keluarga -> tampilkan Setup Keluarga
  if (user && user.role !== 'super_admin' && !family) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Setup Keluarga</h1>
                <p className="text-xs text-slate-500">Halo, {user.nama}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>

          <p className="mb-4 text-sm text-slate-600">
            Anda belum tergabung dalam keluarga. Buat arsip keluarga baru sebagai Kepala
            Keluarga, atau masukkan kode undangan dari Kepala Keluarga Anda.
          </p>

          <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setFamilyMode('create');
                setError('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                familyMode === 'create'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Buat Keluarga Baru
            </button>
            <button
              type="button"
              onClick={() => {
                setFamilyMode('join');
                setError('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                familyMode === 'join'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gabung Kode Undangan
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleFamilySubmit} className="space-y-4">
            {familyMode === 'create' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Keluarga
                </label>
                <input
                  type="text"
                  required
                  value={namaKeluarga}
                  onChange={(e) => setNamaKeluarga(e.target.value)}
                  placeholder="Contoh: Keluarga Budi Santoso"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Anda akan menjadi Kepala Keluarga dan memperoleh kode undangan unik.
                </p>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Kode Undangan Keluarga
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={kodeUndangan}
                    onChange={(e) => setKodeUndangan(e.target.value.toUpperCase())}
                    placeholder="Contoh: A7K9P2M4"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm uppercase tracking-wider outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Minta kode undangan 8 karakter dari Kepala Keluarga Anda.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {loading
                ? 'Memproses...'
                : familyMode === 'create'
                  ? 'Buat Keluarga & Mulai'
                  : 'Gabung ke Keluarga'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Arsip Keuangan Keluarga</h1>
          <p className="mt-1 text-xs text-slate-500">
            Catatan &amp; arsip keuangan keluarga terpadu berbasis PWA
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              authMode === 'login'
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              authMode === 'register'
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Akun
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {authMode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama Anda"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Surel (Email)</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@contoh.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Kata Sandi</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
          >
            {loading
              ? 'Memproses...'
              : authMode === 'login'
                ? 'Masuk ke Aplikasi'
                : 'Daftar & Lanjutkan'}
          </button>

          {authMode === 'login' && (
            <p className="pt-1 text-center text-xs text-slate-500">
              Lupa kata sandi? Hubungi Admin / Pengembang untuk reset.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
