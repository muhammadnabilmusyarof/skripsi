require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'arsip_keuangan_keluarga';
const DB_SSL = process.env.DB_SSL === 'true';

const DEFAULT_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || 'admin@arsipkeuangan.local';
const DEFAULT_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'AdminKeuangan123!';
const DEFAULT_ADMIN_NAMA = 'Super Admin';

async function migrate() {
  let connection;
  try {
    console.log(`Menghubungkan ke MySQL (${DB_HOST}:${DB_PORT}) sebagai '${DB_USER}'...`);
    connection = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      ...(DB_SSL ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
      multipleStatements: false,
    });

    console.log(`Memastikan database '${DB_NAME}' tersedia...`);
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${DB_NAME}\``);

    console.log('Menjalankan migrasi tabel secara berurutan...');

    // 1. Tabel users
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`users\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`nama\` VARCHAR(100) NOT NULL,
        \`email\` VARCHAR(150) NOT NULL,
        \`password_hash\` VARCHAR(255) NOT NULL,
        \`role\` ENUM('user', 'super_admin') NOT NULL DEFAULT 'user',
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_users_email\` (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Pembaruan non-destruktif: pastikan kolom role ada pada tabel users yang sudah terbentuk sebelumnya
    const [roleColumns] = await connection.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'
       LIMIT 1`,
      [DB_NAME]
    );
    if (roleColumns.length === 0) {
      await connection.query(
        `ALTER TABLE \`users\`
         ADD COLUMN \`role\` ENUM('user', 'super_admin') NOT NULL DEFAULT 'user' AFTER \`password_hash\``
      );
      console.log("  [OK] Kolom 'role' ditambahkan ke tabel users");
    }
    console.log('  [OK] Tabel users');

    // 2. Tabel families
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`families\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`nama_keluarga\` VARCHAR(120) NOT NULL,
        \`kode_undangan\` VARCHAR(16) NOT NULL,
        \`owner_user_id\` INT UNSIGNED NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_families_kode_undangan\` (\`kode_undangan\`),
        KEY \`idx_families_owner\` (\`owner_user_id\`),
        CONSTRAINT \`fk_families_owner\` FOREIGN KEY (\`owner_user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  [OK] Tabel families');

    // 3. Tabel family_members
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`family_members\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`family_id\` INT UNSIGNED NOT NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`peran\` ENUM('kepala', 'anggota') NOT NULL DEFAULT 'anggota',
        \`joined_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_family_members_family_user\` (\`family_id\`, \`user_id\`),
        KEY \`idx_family_members_user\` (\`user_id\`),
        CONSTRAINT \`fk_family_members_family\` FOREIGN KEY (\`family_id\`) REFERENCES \`families\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_family_members_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  [OK] Tabel family_members');

    // 4. Tabel categories
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`categories\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`family_id\` INT UNSIGNED NOT NULL,
        \`nama\` VARCHAR(100) NOT NULL,
        \`jenis\` ENUM('pemasukan', 'pengeluaran') NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL DEFAULT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_categories_family_updated\` (\`family_id\`, \`updated_at\`),
        CONSTRAINT \`fk_categories_family\` FOREIGN KEY (\`family_id\`) REFERENCES \`families\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  [OK] Tabel categories');

    // 5. Tabel transactions
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`transactions\` (
        \`id\` CHAR(36) NOT NULL,
        \`family_id\` INT UNSIGNED NOT NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`category_id\` INT UNSIGNED NOT NULL,
        \`jenis\` ENUM('pemasukan', 'pengeluaran') NOT NULL,
        \`nominal\` DECIMAL(15, 2) NOT NULL,
        \`tanggal\` DATE NOT NULL,
        \`catatan\` TEXT NULL,
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL DEFAULT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_transactions_family_tanggal\` (\`family_id\`, \`tanggal\`),
        KEY \`idx_transactions_family_updated\` (\`family_id\`, \`updated_at\`),
        KEY \`idx_transactions_user\` (\`user_id\`),
        KEY \`idx_transactions_category\` (\`category_id\`),
        CONSTRAINT \`fk_transactions_family\` FOREIGN KEY (\`family_id\`) REFERENCES \`families\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_transactions_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_transactions_category\` FOREIGN KEY (\`category_id\`) REFERENCES \`categories\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  [OK] Tabel transactions');

    // Seeder idempoten Super Admin
    const [existingAdmins] = await connection.query(
      'SELECT id, role FROM users WHERE email = ? LIMIT 1',
      [DEFAULT_ADMIN_EMAIL]
    );
    if (existingAdmins.length === 0) {
      const adminPasswordHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
      await connection.query(
        "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'super_admin')",
        [DEFAULT_ADMIN_NAMA, DEFAULT_ADMIN_EMAIL, adminPasswordHash]
      );
      console.log(`  [OK] Akun Super Admin bawaan dibuat (${DEFAULT_ADMIN_EMAIL})`);
    } else {
      if (existingAdmins[0].role !== 'super_admin') {
        await connection.query("UPDATE users SET role = 'super_admin' WHERE id = ?", [
          existingAdmins[0].id,
        ]);
      }
      console.log(`  [OK] Akun Super Admin sudah tersedia (${DEFAULT_ADMIN_EMAIL})`);
    }

    const [tables] = await connection.query('SHOW TABLES');
    console.log('\nVerifikasi tabel pada database:', tables.map((row) => Object.values(row)[0]).join(', '));
    console.log('Migrasi basis data selesai tanpa error.');
  } catch (error) {
    console.error('Gagal menjalankan migrasi basis data:', error.message || error.code || error);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

migrate();
