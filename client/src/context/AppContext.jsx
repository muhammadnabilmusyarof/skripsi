import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, clearAllLocalData } from '../db/dexie';
import {
  apiRequest,
  getStoredToken,
  SESSION_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
} from '../services/api';
import { syncWithServer } from '../services/sync';

const AppContext = createContext(null);

function loadStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { user: null, family: null };
  } catch {
    return { user: null, family: null };
  }
}

export function AppProvider({ children }) {
  const initialSession = loadStoredSession();
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => initialSession.user);
  const [family, setFamily] = useState(() => initialSession.family);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  const pendingCount = useLiveQuery(() => db.outbox.count(), [], 0);
  const lastSyncMeta = useLiveQuery(() => db.meta.get('last_sync'), [], null);
  const lastSync = lastSyncMeta?.value || null;

  const persistSession = useCallback((nextToken, nextUser, nextFamily) => {
    if (nextToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    if (nextUser) {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ user: nextUser, family: nextFamily || null })
      );
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
    setToken(nextToken || '');
    setUser(nextUser || null);
    setFamily(nextFamily || null);
  }, []);

  const syncNow = useCallback(async () => {
    if (!getStoredToken() || user?.role === 'super_admin' || !family?.id) return null;
    if (!navigator.onLine) return { status: 'offline' };

    setIsSyncing(true);
    setSyncError('');
    try {
      const result = await syncWithServer();
      const errMeta = await db.meta.get('last_sync_error');
      if (errMeta?.value) {
        setSyncError(errMeta.value);
      }
      return result;
    } catch (error) {
      if (error.status === 401) {
        persistSession('', null, null);
      } else {
        setSyncError(error.message || 'Gagal menyinkronkan data.');
      }
      return null;
    } finally {
      setIsSyncing(false);
    }
  }, [family?.id, persistSession, user?.role]);

  const refreshProfile = useCallback(async () => {
    if (!getStoredToken() || !navigator.onLine) return;
    try {
      const data = await apiRequest('/api/auth/me', { method: 'GET' });
      persistSession(getStoredToken(), data.user, data.family);
      if (Array.isArray(data.members) && data.members.length > 0 && data.family?.id) {
        const normalized = data.members.map((m) => ({
          ...m,
          family_id: m.family_id ?? data.family.id,
        }));
        await db.transaction('rw', db.members, async () => {
          await db.members.clear();
          await db.members.bulkPut(normalized);
        });
      }
    } catch (error) {
      if (error.status === 401) {
        persistSession('', null, null);
      }
    }
  }, [persistSession]);

  const loginSuccess = useCallback(
    async (data) => {
      const prevSession = loadStoredSession();
      if (
        prevSession.user?.id &&
        (prevSession.user.id !== data.user.id ||
          prevSession.family?.id !== data.family?.id)
      ) {
        await clearAllLocalData();
      }
      persistSession(data.token, data.user, data.family);
      if (Array.isArray(data.members) && data.members.length > 0 && data.family?.id) {
        const normalized = data.members.map((m) => ({
          ...m,
          family_id: m.family_id ?? data.family.id,
        }));
        await db.transaction('rw', db.members, async () => {
          await db.members.clear();
          await db.members.bulkPut(normalized);
        });
      }
    },
    [persistSession]
  );

  const setFamilySession = useCallback(
    async (nextFamily, nextMembers = []) => {
      persistSession(getStoredToken(), user, nextFamily);
      if (Array.isArray(nextMembers) && nextMembers.length > 0 && nextFamily?.id) {
        const normalized = nextMembers.map((m) => ({
          ...m,
          family_id: m.family_id ?? nextFamily.id,
        }));
        await db.transaction('rw', db.members, async () => {
          await db.members.clear();
          await db.members.bulkPut(normalized);
        });
      }
    },
    [persistSession, user]
  );

  const logout = useCallback(async () => {
    await clearAllLocalData();
    persistSession('', null, null);
    setSyncError('');
  }, [persistSession]);

  // Monitor status online/offline & jalankan sinkronisasi otomatis saat kembali online
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  // Tangkap prompt instalasi PWA
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    const handleInstalled = () => {
      setInstallPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Sinkronisasi awal saat sesi aktif dan online (tidak dijalankan untuk super_admin)
  useEffect(() => {
    if (!token || user?.role === 'super_admin') return;
    if (family?.id && isOnline) {
      syncNow();
    } else if (!family?.id && isOnline) {
      refreshProfile();
    }
  }, [token, user?.role, family?.id, isOnline, syncNow, refreshProfile]);

  const promptInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return false;
    installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === 'accepted') {
      setInstallPromptEvent(null);
    }
    return outcome === 'accepted';
  }, [installPromptEvent]);

  const syncStatus = !isOnline
    ? 'offline'
    : isSyncing
      ? 'syncing'
      : pendingCount > 0
        ? 'pending'
        : 'synced';

  return (
    <AppContext.Provider
      value={{
        token,
        user,
        family,
        isOnline,
        isSyncing,
        pendingCount,
        lastSync,
        syncStatus,
        syncError,
        canInstallPwa: Boolean(installPromptEvent),
        promptInstallPwa,
        loginSuccess,
        setFamilySession,
        refreshProfile,
        syncNow,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp harus digunakan di dalam AppProvider.');
  }
  return ctx;
}
