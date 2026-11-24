import { pool } from './index.js';
import { migrate } from './migrate.js';
import { seed } from './seed.js';

export async function reset() {
  console.log('[Reset] Resetting database (dropping existing tables)...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(`
      DROP TABLE IF EXISTS visits CASCADE;
      DROP TABLE IF EXISTS passes CASCADE;
      DROP TABLE IF EXISTS users CASCADE;
      DROP TABLE IF EXISTS flats CASCADE;
    `);
    await client.query('COMMIT');
    console.log('[Reset] All tables dropped.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Reset] Failed to drop tables:', err.message);
    throw err;
  } finally {
    client.release();
  }

  // Re-run migration and seed
  await migrate();
  await seed();
}

// Run directly when executed from CLI
if (process.argv[1] && process.argv[1].endsWith('reset.js')) {
  reset()
    .then(() => {
      console.log('[Reset] Database reset, migrated, and seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Reset] Aborted with error:', err.message);
      process.exit(1);
    });
}
