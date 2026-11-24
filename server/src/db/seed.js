import bcrypt from 'bcryptjs';
import { pool } from './index.js';

export async function seed() {
  console.log('[Seed] Starting database seeding...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Clear existing data safely (idempotent)
    console.log('[Seed] Clearing existing table data...');
    await client.query(`
      TRUNCATE TABLE visits, passes, users, flats RESTART IDENTITY CASCADE;
    `);

    // 2. Hash demo password
    const demoPasswordHash = await bcrypt.hash('demo1234', 10);

    // 3. Insert Flats (Block A: 101 to 106)
    console.log('[Seed] Inserting flats...');
    const flatsData = [
      ['Block A', '101'],
      ['Block A', '102'],
      ['Block A', '103'],
      ['Block A', '104'],
      ['Block A', '105'],
      ['Block A', '106'],
    ];

    const flatRows = [];
    for (const [block, number] of flatsData) {
      const res = await client.query(
        'INSERT INTO flats (block, number) VALUES ($1, $2) RETURNING id, block, number',
        [block, number]
      );
      flatRows.push(res.rows[0]);
    }

    // 4. Insert Admin & Guards
    console.log('[Seed] Inserting staff users (admin, guards)...');
    const adminRes = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, email, role`,
      ['Society Administrator', 'admin@demo.com', '+91 90000 00001', demoPasswordHash, 'admin', null]
    );
    const adminUser = adminRes.rows[0];

    const guard1Res = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, email, role`,
      ['Guard Ramesh Kumar', 'guard1@demo.com', '+91 90000 00002', demoPasswordHash, 'guard', null]
    );
    const guard1 = guard1Res.rows[0];

    const guard2Res = await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, email, role`,
      ['Guard Suresh Singh', 'guard2@demo.com', '+91 90000 00003', demoPasswordHash, 'guard', null]
    );
    const guard2 = guard2Res.rows[0];

    // 5. Insert 6 Residents (one per flat)
    console.log('[Seed] Inserting residents...');
    const residentNames = [
      'Aarav Sharma',
      'Priya Patel',
      'Rohan Mehta',
      'Ananya Iyer',
      'Vikram Verma',
      'Sneha Reddy',
    ];

    const residentRows = [];
    for (let i = 0; i < 6; i++) {
      const res = await client.query(
        `INSERT INTO users (name, email, phone, password_hash, role, flat_id)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, email, role, flat_id`,
        [
          residentNames[i],
          `resident${i + 1}@demo.com`,
          `+91 98765 0000${i + 1}`,
          demoPasswordHash,
          'resident',
          flatRows[i].id,
        ]
      );
      residentRows.push(res.rows[0]);
    }

    // 6. Insert Pre-approved Passes
    console.log('[Seed] Inserting sample passes...');
    const now = new Date();
    const daysAgo = (days, hours = 0) => new Date(now.getTime() - (days * 24 + hours) * 3600 * 1000);
    const daysFromNow = (days, hours = 0) => new Date(now.getTime() + (days * 24 + hours) * 3600 * 1000);

    const passesData = [
      {
        resident_id: residentRows[0].id,
        flat_id: flatRows[0].id,
        visitor_name: 'Kavita Das',
        visitor_phone: '+91 91234 56780',
        purpose: 'Family Visit',
        code: '149201',
        valid_from: daysAgo(5, 2),
        valid_to: daysAgo(5, -6),
        status: 'used',
      },
      {
        resident_id: residentRows[1].id,
        flat_id: flatRows[1].id,
        visitor_name: 'Amit Trivedi',
        visitor_phone: '+91 91234 56781',
        purpose: 'Work Colleague',
        code: '385920',
        valid_from: daysAgo(0, 1),
        valid_to: daysFromNow(1),
        status: 'active',
      },
      {
        resident_id: residentRows[2].id,
        flat_id: flatRows[2].id,
        visitor_name: 'Deepak Joshi',
        visitor_phone: '+91 91234 56782',
        purpose: 'Interior Consultation',
        code: '724189',
        valid_from: daysAgo(1),
        valid_to: daysFromNow(2),
        status: 'active',
      },
      {
        resident_id: residentRows[3].id,
        flat_id: flatRows[3].id,
        visitor_name: 'Sunil Kumar',
        visitor_phone: '+91 91234 56783',
        purpose: 'Courier Delivery',
        code: '512943',
        valid_from: daysAgo(4),
        valid_to: daysAgo(3),
        status: 'cancelled',
      },
      {
        resident_id: residentRows[4].id,
        flat_id: flatRows[4].id,
        visitor_name: 'Manish Gupta',
        visitor_phone: '+91 91234 56784',
        purpose: 'Guest Dinner',
        code: '890312',
        valid_from: daysAgo(2, 4),
        valid_to: daysAgo(2, -4),
        status: 'used',
      },
      {
        resident_id: residentRows[5].id,
        flat_id: flatRows[5].id,
        visitor_name: 'Neha Saxena',
        visitor_phone: '+91 91234 56785',
        purpose: 'Weekend Guest',
        code: '630194',
        valid_from: daysAgo(6),
        valid_to: daysAgo(5),
        status: 'used',
      },
    ];

    const passRows = [];
    for (const p of passesData) {
      const res = await client.query(
        `INSERT INTO passes (resident_id, flat_id, visitor_name, visitor_phone, purpose, code, valid_from, valid_to, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, code, status`,
        [p.resident_id, p.flat_id, p.visitor_name, p.visitor_phone, p.purpose, p.code, p.valid_from, p.valid_to, p.status]
      );
      passRows.push(res.rows[0]);
    }

    // 7. Insert 15 Sample Visits spread over the last 7 days with a mix of statuses
    console.log('[Seed] Inserting sample visits...');
    const visitsData = [
      // 1. Exited (6 days ago, Pre-approved pass)
      {
        flat_id: flatRows[5].id,
        pass_id: passRows[5].id,
        visitor_name: 'Neha Saxena',
        visitor_phone: '+91 91234 56785',
        purpose: 'Weekend Guest',
        type: 'pre_approved',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[5].id,
        entry_time: daysAgo(6, 2),
        exit_time: daysAgo(6, -3),
        created_at: daysAgo(6, 4),
      },
      // 2. Exited (5 days ago, Pre-approved pass)
      {
        flat_id: flatRows[0].id,
        pass_id: passRows[0].id,
        visitor_name: 'Kavita Das',
        visitor_phone: '+91 91234 56780',
        purpose: 'Family Visit',
        type: 'pre_approved',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[0].id,
        entry_time: daysAgo(5, 1),
        exit_time: daysAgo(5, -4),
        created_at: daysAgo(5, 3),
      },
      // 3. Denied (5 days ago, Walk-in)
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Unknown Sales Agent',
        visitor_phone: '+91 99999 11111',
        purpose: 'Water Purifier Promotion',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[1].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(5, 5),
      },
      // 4. Exited (4 days ago, Walk-in service)
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Rajesh Electrician',
        visitor_phone: '+91 98888 22222',
        purpose: 'Appliance Repair',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: daysAgo(4, 2),
        exit_time: daysAgo(4, 0),
        created_at: daysAgo(4, 3),
      },
      // 5. Expired (4 days ago, Pre-approved pass cancelled/not used)
      {
        flat_id: flatRows[3].id,
        pass_id: passRows[3].id,
        visitor_name: 'Sunil Kumar',
        visitor_phone: '+91 91234 56783',
        purpose: 'Courier Delivery',
        type: 'pre_approved',
        status: 'expired',
        logged_by: null,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(4, 8),
      },
      // 6. Exited (3 days ago, Walk-in delivery)
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Swiggy Delivery Partner',
        visitor_phone: '+91 97777 33333',
        purpose: 'Food Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(3, 4),
        exit_time: daysAgo(3, 3),
        created_at: daysAgo(3, 5),
      },
      // 7. Denied (3 days ago, Walk-in)
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Solar Panel Promoter',
        visitor_phone: '+91 96666 44444',
        purpose: 'Marketing Survey',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(3, 6),
      },
      // 8. Exited (2 days ago, Pre-approved dinner guest)
      {
        flat_id: flatRows[4].id,
        pass_id: passRows[4].id,
        visitor_name: 'Manish Gupta',
        visitor_phone: '+91 91234 56784',
        purpose: 'Guest Dinner',
        type: 'pre_approved',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(2, 4),
        exit_time: daysAgo(2, 0),
        created_at: daysAgo(2, 6),
      },
      // 9. Exited (2 days ago, Walk-in cleaning service)
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Urban Company Cleaner',
        visitor_phone: '+91 95555 55555',
        purpose: 'Deep House Cleaning',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[5].id,
        entry_time: daysAgo(2, 6),
        exit_time: daysAgo(2, 2),
        created_at: daysAgo(2, 7),
      },
      // 10. Exited (1 day ago, Walk-in grocery)
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Blinkit Rider',
        visitor_phone: '+91 94444 66666',
        purpose: 'Grocery Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(1, 5),
        exit_time: daysAgo(1, 4),
        created_at: daysAgo(1, 6),
      },
      // 11. Inside (Currently inside, Pre-approved pass)
      {
        flat_id: flatRows[1].id,
        pass_id: passRows[1].id,
        visitor_name: 'Amit Trivedi',
        visitor_phone: '+91 91234 56781',
        purpose: 'Work Colleague',
        type: 'pre_approved',
        status: 'inside',
        logged_by: guard1.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(0, 2),
        exit_time: null,
        created_at: daysAgo(0, 3),
      },
      // 12. Inside (Currently inside, Walk-in plumber)
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'Karan Plumber',
        visitor_phone: '+91 93333 77777',
        purpose: 'Bathroom Leakage Repair',
        type: 'walk_in',
        status: 'inside',
        logged_by: guard2.id,
        decided_by: residentRows[3].id,
        entry_time: daysAgo(0, 1),
        exit_time: null,
        created_at: daysAgo(0, 2),
      },
      // 13. Approved (Approved walk-in at gate, waiting to enter)
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Harish Carpenter',
        visitor_phone: '+91 92222 88888',
        purpose: 'Furniture Assembly',
        type: 'walk_in',
        status: 'approved',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(0, 0, 45), // 45 mins ago
      },
      // 14. Pending (Walk-in at gate, awaiting resident decision)
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Amazon Courier',
        visitor_phone: '+91 91111 99999',
        purpose: 'Parcel Delivery',
        type: 'walk_in',
        status: 'pending',
        logged_by: guard2.id,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(0, 0, 10), // 10 mins ago
      },
      // 15. Expired (Pre-approved visit that was never checked in)
      {
        flat_id: flatRows[2].id,
        pass_id: passRows[2].id,
        visitor_name: 'Deepak Joshi',
        visitor_phone: '+91 91234 56782',
        purpose: 'Interior Consultation',
        type: 'pre_approved',
        status: 'expired',
        logged_by: null,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(6, 12),
      },
    ];

    for (const v of visitsData) {
      await client.query(
        `INSERT INTO visits (
          flat_id, pass_id, visitor_name, visitor_phone, purpose,
          type, status, logged_by, decided_by, entry_time, exit_time, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          v.flat_id,
          v.pass_id,
          v.visitor_name,
          v.visitor_phone,
          v.purpose,
          v.type,
          v.status,
          v.logged_by,
          v.decided_by,
          v.entry_time,
          v.exit_time,
          v.created_at,
        ]
      );
    }

    await client.query('COMMIT');
    console.log('[Seed] Seeding completed successfully.');

    // 8. Query and log row counts
    const flatsCount = await client.query('SELECT COUNT(*)::int as count FROM flats');
    const usersCount = await client.query('SELECT COUNT(*)::int as count FROM users');
    const passesCount = await client.query('SELECT COUNT(*)::int as count FROM passes');
    const visitsCount = await client.query('SELECT COUNT(*)::int as count FROM visits');

    console.log('\n--- Database Table Row Counts ---');
    console.log(`flats:  ${flatsCount.rows[0].count} rows`);
    console.log(`users:  ${usersCount.rows[0].count} rows`);
    console.log(`passes: ${passesCount.rows[0].count} rows`);
    console.log(`visits: ${visitsCount.rows[0].count} rows`);
    console.log('---------------------------------\n');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Seed] Seeding failed:', err.message);
    throw err;
  } finally {
    client.release();
  }
}

// Run directly when executed from CLI
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seed()
    .then(() => {
      console.log('[Seed] Completed.');
      process.exit(0);
    })
    .catch(() => {
      console.error('[Seed] Aborted with error.');
      process.exit(1);
    });
}
