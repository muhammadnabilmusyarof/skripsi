import Dexie from 'dexie';

export const db = new Dexie('ArsipKeuanganKeluargaDB');

db.version(1).stores({
  transactions:
    'id, family_id, user_id, category_id, jenis, tanggal, updated_at, deleted_at, sync_status',
  outbox: '++queue_id, &transaction_id, operation, updated_at',
  categories: 'id, family_id, jenis, updated_at, deleted_at',
  members: 'user_id, family_id, peran',
  meta: 'key',
});

export async function clearAllLocalData() {
  await db.transaction(
    'rw',
    db.transactions,
    db.outbox,
    db.categories,
    db.members,
    db.meta,
    async () => {
      await db.transactions.clear();
      await db.outbox.clear();
      await db.categories.clear();
      await db.members.clear();
      await db.meta.clear();
    }
  );
}
