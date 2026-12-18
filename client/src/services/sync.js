import { db } from '../db/dexie';
import { apiRequest } from './api';
import { generateUuid } from '../utils/format';

let activeSyncPromise = null;

export async function saveTransactionOfflineFirst({
  id,
  familyId,
  user,
  category,
  jenis,
  nominal,
  tanggal,
  catatan,
}) {
  const nowIso = new Date().toISOString();
  const txId = id || generateUuid();

  const existing = id ? await db.transactions.get(id) : null;

  const record = {
    id: txId,
    family_id: familyId,
    user_id: existing ? existing.user_id : user.id,
    category_id: Number(category.id),
    jenis,
    nominal: Number(nominal),
    tanggal,
    catatan: catatan ? catatan.trim() : '',
    updated_at: nowIso,
    deleted_at: null,
    sync_status: 'pending',
    nama_kategori: category.nama,
    nama_anggota: existing ? existing.nama_anggota : user.nama,
  };

  await db.transaction('rw', db.transactions, db.outbox, async () => {
    await db.transactions.put(record);
    await db.outbox.put({
      transaction_id: txId,
      operation: 'upsert',
      payload: {
        id: record.id,
        category_id: record.category_id,
        jenis: record.jenis,
        nominal: record.nominal,
        tanggal: record.tanggal,
        catatan: record.catatan,
        updated_at: record.updated_at,
        deleted_at: null,
      },
      updated_at: nowIso,
    });
  });

  if (navigator.onLine) {
    try {
      await syncWithServer();
    } catch {
      // Tetap tersimpan sebagai pending di IndexedDB bila jaringan gagal
    }
  }

  return record;
}

export async function deleteTransactionOfflineFirst(txId) {
  const existing = await db.transactions.get(txId);
  if (!existing) return;

  const nowIso = new Date().toISOString();
  const updatedRecord = {
    ...existing,
    updated_at: nowIso,
    deleted_at: nowIso,
    sync_status: 'pending',
  };

  await db.transaction('rw', db.transactions, db.outbox, async () => {
    await db.transactions.put(updatedRecord);
    await db.outbox.put({
      transaction_id: txId,
      operation: 'delete',
      payload: {
        id: existing.id,
        category_id: existing.category_id,
        jenis: existing.jenis,
        nominal: existing.nominal,
        tanggal: existing.tanggal,
        catatan: existing.catatan || '',
        updated_at: nowIso,
        deleted_at: nowIso,
      },
      updated_at: nowIso,
    });
  });

  if (navigator.onLine) {
    try {
      await syncWithServer();
    } catch {
      // Tetap menunggu sinkronisasi otomatis saat online kembali
    }
  }
}

export async function syncWithServer() {
  if (!navigator.onLine) {
    return { status: 'offline', syncedCount: 0 };
  }

  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    let syncedCount = 0;

    // 1. Push antrean perubahan lokal (outbox) ke server
    const outboxItems = await db.outbox.orderBy('updated_at').toArray();
    if (outboxItems.length > 0) {
      const pushPayload = outboxItems.map((item) => item.payload);
      const pushResult = await apiRequest('/api/sync/push', {
        method: 'POST',
        body: JSON.stringify({ transactions: pushPayload }),
      });

      const resolvedIds = [
        ...(pushResult.synced_ids || []),
        ...(pushResult.skipped_ids || []),
      ];
      syncedCount = resolvedIds.length;

      await db.transaction('rw', db.transactions, db.outbox, async () => {
        for (const id of resolvedIds) {
          await db.outbox.where('transaction_id').equals(id).delete();
          const localTx = await db.transactions.get(id);
          if (localTx) {
            await db.transactions.update(id, { sync_status: 'synced' });
          }
        }
      });

      if (Array.isArray(pushResult.errors) && pushResult.errors.length > 0) {
        const firstErr = pushResult.errors[0];
        await db.meta.put({
          key: 'last_sync_error',
          value: firstErr.reason || 'Sebagian data gagal disinkronkan.',
        });
      } else {
        await db.meta.delete('last_sync_error');
      }
    }

    // 2. Pull pembaruan terbaru sejak last_sync dari server
    const lastSyncMeta = await db.meta.get('last_sync');
    const lastSync = lastSyncMeta?.value || '';
    const pullUrl = lastSync
      ? `/api/sync/pull?last_sync=${encodeURIComponent(lastSync)}`
      : '/api/sync/pull';

    const pullResult = await apiRequest(pullUrl, { method: 'GET' });

    await db.transaction(
      'rw',
      db.categories,
      db.members,
      db.transactions,
      db.outbox,
      db.meta,
      async () => {
        if (Array.isArray(pullResult.categories)) {
          for (const cat of pullResult.categories) {
            await db.categories.put(cat);
          }
        }

        if (Array.isArray(pullResult.members) && pullResult.members.length > 0) {
          const fallbackFamilyId = pullResult.categories?.[0]?.family_id ?? pullResult.transactions?.[0]?.family_id;
          const normalizedMembers = pullResult.members.map((m) => ({
            ...m,
            family_id: m.family_id ?? fallbackFamilyId,
          }));
          await db.members.clear();
          await db.members.bulkPut(normalizedMembers);
        }

        const pendingOutbox = await db.outbox.toArray();
        const pendingMap = new Map(pendingOutbox.map((o) => [o.transaction_id, o]));

        if (Array.isArray(pullResult.transactions)) {
          for (const remoteTx of pullResult.transactions) {
            const pendingItem = pendingMap.get(remoteTx.id);
            if (pendingItem) {
              const localMs = new Date(pendingItem.updated_at).getTime();
              const remoteMs = new Date(remoteTx.updated_at).getTime();
              if (localMs > remoteMs) {
                continue;
              }
            }
            await db.transactions.put({
              ...remoteTx,
              sync_status: 'synced',
            });
          }
        }

        if (pullResult.server_time) {
          await db.meta.put({ key: 'last_sync', value: pullResult.server_time });
        }
      }
    );

    return {
      status: 'synced',
      syncedCount,
      serverTime: pullResult.server_time,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}
