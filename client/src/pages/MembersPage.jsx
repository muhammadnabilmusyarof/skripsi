import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Copy, Crown, User, Users } from 'lucide-react';
import { db } from '../db/dexie';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/api';

export default function MembersPage() {
  const { family, user, isOnline } = useApp();
  const [copied, setCopied] = useState(false);

  const members = useLiveQuery(
    () => (family?.id ? db.members.where('family_id').equals(family.id).toArray() : []),
    [family?.id],
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function loadMembers() {
      if (!isOnline || !family?.id) return;
      try {
        const data = await apiRequest('/api/families', { method: 'GET' });
        if (!cancelled && Array.isArray(data.members)) {
          const normalized = data.members.map((m) => ({
            ...m,
            family_id: m.family_id ?? family.id,
          }));
          await db.transaction('rw', db.members, async () => {
            await db.members.clear();
            await db.members.bulkPut(normalized);
          });
        }
      } catch {
        // Gunakan cache anggota dari IndexedDB
      }
    }
    loadMembers();
    return () => {
      cancelled = true;
    };
  }, [isOnline, family?.id]);

  const handleCopyCode = async () => {
    if (!family?.kode_undangan) return;
    try {
      await navigator.clipboard.writeText(family.kode_undangan);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan bila clipboard tidak diizinkan
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 sm:text-lg">
            Anggota Keluarga
          </h1>
          <p className="text-xs text-slate-500">{family?.nama_keluarga}</p>
        </div>
      </div>

      {/* Kartu Kode Undangan */}
      <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 shadow-sm">
        <p className="text-xs font-semibold text-teal-900">Kode Undangan Keluarga</p>
        <p className="mt-1 text-xs text-teal-700">
          Bagikan kode ini agar anggota keluarga lain dapat bergabung dan mencatat keuangan
          bersama.
        </p>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white px-4 py-3">
          <span className="font-mono text-lg font-bold tracking-widest text-teal-800">
            {family?.kode_undangan}
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Disalin' : 'Salin Kode'}
          </button>
        </div>
      </section>

      {/* Daftar Anggota */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-slate-900">
          Daftar Anggota ({members.length})
        </h2>

        {members.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            Memuat daftar anggota keluarga...
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {members.map((member) => {
              const isHead = member.peran === 'kepala';
              const isSelf = member.user_id === user?.id;
              return (
                <li
                  key={member.user_id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isHead
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isHead ? <Crown className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {member.nama}{' '}
                        {isSelf && (
                          <span className="text-xs font-normal text-teal-700">(Anda)</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">{member.email}</p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isHead
                        ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {isHead ? 'Kepala Keluarga' : 'Anggota'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
