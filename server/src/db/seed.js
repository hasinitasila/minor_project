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
      TRUNCATE TABLE delivery_rules, push_subscriptions, complaint_updates, complaints, notice_reads, notices, visits, passes, users, flats RESTART IDENTITY CASCADE;
    `);

    // 2. Hash demo password (from SEED_PASSWORD env or default)
    const seedPassword = process.env.SEED_PASSWORD || 'demo1234';
    const demoPasswordHash = await bcrypt.hash(seedPassword, 10);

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

    // 6. Insert Pre-approved Passes with FIXED, documented demo codes
    console.log('[Seed] Inserting documented demo passes...');
    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
    const daysAgo = (d, h = 0) => new Date(now.getTime() - (d * 24 + h) * 3600 * 1000);
    const daysFromNow = (d, h = 0) => new Date(now.getTime() + (d * 24 + h) * 3600 * 1000);

    const passesData = [
      // 111111: Active, valid for 7 days from seed time (Flat 101 - Aarav Sharma)
      {
        resident_id: residentRows[0].id,
        flat_id: flatRows[0].id,
        visitor_name: 'Rahul Verma',
        visitor_phone: '+91 98765 43210',
        purpose: 'Guest Dinner',
        code: '111111',
        valid_from: hoursAgo(1),
        valid_to: daysFromNow(7),
        status: 'active',
      },
      // 222222: Active, valid for 7 days from seed time (Flat 102 - Priya Patel)
      {
        resident_id: residentRows[1].id,
        flat_id: flatRows[1].id,
        visitor_name: 'Pooja Sharma',
        visitor_phone: '+91 98765 43211',
        purpose: 'Courier Delivery',
        code: '222222',
        valid_from: hoursAgo(2),
        valid_to: daysFromNow(7),
        status: 'active',
      },
      // 333333: Cancelled by resident (Flat 103 - Rohan Mehta)
      {
        resident_id: residentRows[2].id,
        flat_id: flatRows[2].id,
        visitor_name: 'Vikram Malhotra',
        visitor_phone: '+91 98765 43212',
        purpose: 'Home Renovation',
        code: '333333',
        valid_from: hoursAgo(4),
        valid_to: daysFromNow(2),
        status: 'cancelled',
      },
      // 444444: Expired pass (Flat 104 - Ananya Iyer)
      {
        resident_id: residentRows[3].id,
        flat_id: flatRows[3].id,
        visitor_name: 'Sunil Kumar',
        visitor_phone: '+91 98765 43213',
        purpose: 'Furniture Delivery',
        code: '444444',
        valid_from: daysAgo(3),
        valid_to: daysAgo(1),
        status: 'active', // valid_to is in the past, so display_status is 'expired'
      },
      // 555555: Starts tomorrow (Flat 105 - Vikram Verma)
      {
        resident_id: residentRows[4].id,
        flat_id: flatRows[4].id,
        visitor_name: 'Anita Desai',
        visitor_phone: '+91 98765 43214',
        purpose: 'Family Weekend',
        code: '555555',
        valid_from: daysFromNow(1, 2),
        valid_to: daysFromNow(5),
        status: 'active',
      },
      // 666666: Already Used (Flat 106 - Sneha Reddy)
      {
        resident_id: residentRows[5].id,
        flat_id: flatRows[5].id,
        visitor_name: 'Kavita Das',
        visitor_phone: '+91 98765 43215',
        purpose: 'Cab Pickup',
        code: '666666',
        valid_from: daysAgo(1),
        valid_to: daysFromNow(1),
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

    // 7. Insert ~40 Sample Visits spread over the last 7 days with realistic mix
    console.log('[Seed] Inserting 40 sample visits...');
    const visitsData = [
      // --- TODAY: Currently Inside (2 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: passRows[0].id,
        visitor_name: 'Rajesh Kulkarni',
        visitor_phone: '+91 91234 50001',
        purpose: 'Guest',
        type: 'pre_approved',
        status: 'inside',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: hoursAgo(1.5),
        exit_time: null,
        created_at: hoursAgo(2),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Mahesh Swamy',
        visitor_phone: '+91 91234 50002',
        purpose: 'Service',
        type: 'walk_in',
        status: 'inside',
        logged_by: guard2.id,
        decided_by: residentRows[2].id,
        entry_time: hoursAgo(0.8),
        exit_time: null,
        created_at: hoursAgo(1),
      },

      // --- TODAY: Exited (4 visits) ---
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Swiggy Delivery Partner',
        visitor_phone: '+91 91234 50003',
        purpose: 'Delivery',
        company: 'Swiggy',
        auto_approved: true,
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: null,
        entry_time: hoursAgo(3),
        exit_time: hoursAgo(2.7), // 18m duration
        created_at: hoursAgo(3.1),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Uber Driver',
        visitor_phone: '+91 91234 50004',
        purpose: 'Cab',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[4].id,
        entry_time: hoursAgo(5),
        exit_time: hoursAgo(4.8), // 12m duration
        created_at: hoursAgo(5.1),
      },
      {
        flat_id: flatRows[3].id,
        pass_id: passRows[1].id,
        visitor_name: 'Arun Bhatia',
        visitor_phone: '+91 91234 50005',
        purpose: 'Family',
        type: 'pre_approved',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[3].id,
        entry_time: hoursAgo(7),
        exit_time: hoursAgo(4), // 3h duration
        created_at: hoursAgo(8),
      },
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Amazon Courier',
        visitor_phone: '+91 91234 50006',
        purpose: 'Delivery',
        company: 'Amazon',
        auto_approved: false,
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[5].id,
        entry_time: hoursAgo(8),
        exit_time: hoursAgo(7.7), // 18m duration
        created_at: hoursAgo(8.2),
      },

      // --- TODAY: Denied & Expired (2 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Credit Card Sales Agent',
        visitor_phone: '+91 91234 50007',
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: null,
        exit_time: null,
        created_at: hoursAgo(4),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Broadband Technician',
        visitor_phone: '+91 91234 50008',
        purpose: 'Service',
        type: 'walk_in',
        status: 'expired',
        logged_by: guard1.id,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: hoursAgo(6),
      },

      // --- 1 DAY AGO (6 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Blinkit Delivery',
        visitor_phone: '+91 91234 50009',
        purpose: 'Delivery',
        company: 'Blinkit',
        auto_approved: true,
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: null,
        entry_time: daysAgo(1, 2),
        exit_time: daysAgo(1, 1.7),
        created_at: daysAgo(1, 2.1),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Deepak Chopra',
        visitor_phone: '+91 91234 50010',
        purpose: 'Guest',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(1, 4),
        exit_time: daysAgo(1, 1),
        created_at: daysAgo(1, 4.2),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Unknown Solicitor',
        visitor_phone: null,
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(1, 6),
      },
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'Zomato Rider',
        visitor_phone: '+91 91234 50011',
        purpose: 'Delivery',
        company: 'Zomato',
        auto_approved: false,
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[3].id,
        entry_time: daysAgo(1, 8),
        exit_time: daysAgo(1, 7.6),
        created_at: daysAgo(1, 8.1),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Pest Control Services',
        visitor_phone: '+91 91234 50012',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(1, 10),
        exit_time: daysAgo(1, 8.5),
        created_at: daysAgo(1, 10.2),
      },
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Unreachable Delivery',
        visitor_phone: '+91 91234 50013',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'expired',
        logged_by: guard2.id,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(1, 12),
      },

      // --- 2 DAYS AGO (6 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Karan Mehra',
        visitor_phone: '+91 91234 50014',
        purpose: 'Family',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: daysAgo(2, 3),
        exit_time: daysAgo(2, 0),
        created_at: daysAgo(2, 3.2),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Ola Driver',
        visitor_phone: '+91 91234 50015',
        purpose: 'Cab',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(2, 5),
        exit_time: daysAgo(2, 4.8),
        created_at: daysAgo(2, 5.1),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Real Estate Broker',
        visitor_phone: '+91 91234 50016',
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard2.id,
        decided_by: residentRows[2].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(2, 6),
      },
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'BlueDart Courier',
        visitor_phone: '+91 91234 50017',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[3].id,
        entry_time: daysAgo(2, 7),
        exit_time: daysAgo(2, 6.7),
        created_at: daysAgo(2, 7.1),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Geyser Repair Specialist',
        visitor_phone: '+91 91234 50018',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(2, 9),
        exit_time: daysAgo(2, 7.5),
        created_at: daysAgo(2, 9.2),
      },
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Unknown Caller',
        visitor_phone: null,
        purpose: 'Other',
        type: 'walk_in',
        status: 'expired',
        logged_by: guard2.id,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(2, 11),
      },

      // --- 3 DAYS AGO (5 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Flipkart Delivery',
        visitor_phone: '+91 91234 50019',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: daysAgo(3, 2),
        exit_time: daysAgo(3, 1.7),
        created_at: daysAgo(3, 2.1),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Nisha Singhania',
        visitor_phone: '+91 91234 50020',
        purpose: 'Guest',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(3, 4),
        exit_time: daysAgo(3, 2),
        created_at: daysAgo(3, 4.2),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Donation Collector',
        visitor_phone: '+91 91234 50021',
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(3, 6),
      },
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'Electrician Maintenance',
        visitor_phone: '+91 91234 50022',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[3].id,
        entry_time: daysAgo(3, 8),
        exit_time: daysAgo(3, 6.5),
        created_at: daysAgo(3, 8.2),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Instamart Rider',
        visitor_phone: '+91 91234 50023',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(3, 10),
        exit_time: daysAgo(3, 9.7),
        created_at: daysAgo(3, 10.1),
      },

      // --- 4 DAYS AGO (5 visits) ---
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Vikrant Saxena',
        visitor_phone: '+91 91234 50024',
        purpose: 'Guest',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[5].id,
        entry_time: daysAgo(4, 3),
        exit_time: daysAgo(4, 1),
        created_at: daysAgo(4, 3.2),
      },
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Gas Cylinder Delivery',
        visitor_phone: '+91 91234 50025',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: daysAgo(4, 5),
        exit_time: daysAgo(4, 4.6),
        created_at: daysAgo(4, 5.1),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'DTH Repair Service',
        visitor_phone: '+91 91234 50026',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(4, 7),
        exit_time: daysAgo(4, 5.5),
        created_at: daysAgo(4, 7.2),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Insurance Agent',
        visitor_phone: '+91 91234 50027',
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(4, 8),
      },
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'Late Night Delivery',
        visitor_phone: '+91 91234 50028',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'expired',
        logged_by: guard2.id,
        decided_by: null,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(4, 11),
      },

      // --- 5 DAYS AGO (5 visits) ---
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Suresh Raina',
        visitor_phone: '+91 91234 50029',
        purpose: 'Guest',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[0].id,
        entry_time: daysAgo(5, 2),
        exit_time: daysAgo(5, 0),
        created_at: daysAgo(5, 2.2),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'IKEA Furniture Delivery',
        visitor_phone: '+91 91234 50030',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(5, 4),
        exit_time: daysAgo(5, 2.5),
        created_at: daysAgo(5, 4.2),
      },
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Water Tank Cleaner',
        visitor_phone: '+91 91234 50031',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[5].id,
        entry_time: daysAgo(5, 6),
        exit_time: daysAgo(5, 4),
        created_at: daysAgo(5, 6.2),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Gym Subscription Promoters',
        visitor_phone: null,
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard2.id,
        decided_by: residentRows[1].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(5, 8),
      },
      {
        flat_id: flatRows[2].id,
        pass_id: null,
        visitor_name: 'Myntra Express',
        visitor_phone: '+91 91234 50032',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[2].id,
        entry_time: daysAgo(5, 10),
        exit_time: daysAgo(5, 9.7),
        created_at: daysAgo(5, 10.1),
      },

      // --- 6 DAYS AGO (5 visits) ---
      {
        flat_id: flatRows[3].id,
        pass_id: null,
        visitor_name: 'Harish Chandra',
        visitor_phone: '+91 91234 50033',
        purpose: 'Family',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[3].id,
        entry_time: daysAgo(6, 2),
        exit_time: daysAgo(6, 0),
        created_at: daysAgo(6, 2.3),
      },
      {
        flat_id: flatRows[4].id,
        pass_id: null,
        visitor_name: 'Urban Company Carpenter',
        visitor_phone: '+91 91234 50034',
        purpose: 'Service',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard2.id,
        decided_by: residentRows[4].id,
        entry_time: daysAgo(6, 4),
        exit_time: daysAgo(6, 1.5),
        created_at: daysAgo(6, 4.2),
      },
      {
        flat_id: flatRows[5].id,
        pass_id: null,
        visitor_name: 'Medicine Delivery',
        visitor_phone: '+91 91234 50035',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[5].id,
        entry_time: daysAgo(6, 6),
        exit_time: daysAgo(6, 5.7),
        created_at: daysAgo(6, 6.1),
      },
      {
        flat_id: flatRows[0].id,
        pass_id: null,
        visitor_name: 'Solar Panel Sales',
        visitor_phone: null,
        purpose: 'Other',
        type: 'walk_in',
        status: 'denied',
        logged_by: guard2.id,
        decided_by: residentRows[0].id,
        entry_time: null,
        exit_time: null,
        created_at: daysAgo(6, 7),
      },
      {
        flat_id: flatRows[1].id,
        pass_id: null,
        visitor_name: 'Late Evening Food Delivery',
        visitor_phone: '+91 91234 50036',
        purpose: 'Delivery',
        type: 'walk_in',
        status: 'exited',
        logged_by: guard1.id,
        decided_by: residentRows[1].id,
        entry_time: daysAgo(6, 9),
        exit_time: daysAgo(6, 8.7),
        created_at: daysAgo(6, 9.1),
      },
    ];

    for (const v of visitsData) {
      await client.query(
        `INSERT INTO visits (
           flat_id, pass_id, visitor_name, visitor_phone, purpose,
           company, auto_approved,
           type, status, logged_by, decided_by, entry_time, exit_time, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          v.flat_id,
          v.pass_id,
          v.visitor_name,
          v.visitor_phone,
          v.purpose,
          v.company || null,
          Boolean(v.auto_approved),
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

    // 7b. Insert 2 Sample Delivery Auto-Approval Rules for resident1's flat (one active, one expired)
    console.log('[Seed] Inserting sample delivery auto-approval rules...');
    const deliveryRulesSeed = [
      {
        flat_id: flatRows[0].id,
        resident_id: residentRows[0].id,
        company: 'Swiggy',
        expires_at: new Date(now.getTime() + 3 * 3600 * 1000),
        is_active: true,
        created_at: hoursAgo(0.5),
      },
      {
        flat_id: flatRows[0].id,
        resident_id: residentRows[0].id,
        company: 'Amazon',
        expires_at: hoursAgo(2),
        is_active: true,
        created_at: hoursAgo(8),
      },
    ];

    for (const rule of deliveryRulesSeed) {
      await client.query(
        `INSERT INTO delivery_rules (flat_id, resident_id, company, expires_at, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [rule.flat_id, rule.resident_id, rule.company, rule.expires_at, rule.is_active, rule.created_at]
      );
    }

    // 8. Insert 5 Sample Notices (one pinned, one emergency, one already expired)
    console.log('[Seed] Inserting sample notices...');
    const noticesData = [
      {
        title: 'Annual General Body Meeting (AGM) 2026',
        body: 'Dear Residents,\n\nThe Annual General Meeting will be held this Sunday at 10:00 AM in the Clubhouse.\n\nKey agenda items:\n1. Financial audit & maintenance dues review\n2. Security guard roster updates & gate surveillance\n3. Solar rooftop installation project\n\nPlease attend in person or authorize a flat co-owner.',
        category: 'general',
        is_pinned: true,
        created_by: adminUser.id,
        created_at: daysAgo(2),
        updated_at: daysAgo(2),
        expires_at: daysFromNow(10),
      },
      {
        title: 'Lift B2 Under Immediate Emergency Repair',
        body: 'Lift B2 in Tower A has experienced a technical fault with the braking sensor. Certified elevator technicians are on-site.\n\nPlease use Lift B1 or the main stairwell until further notice.\nExpected restoration: 3 hours.',
        category: 'emergency',
        is_pinned: false,
        created_by: adminUser.id,
        created_at: hoursAgo(1),
        updated_at: hoursAgo(1),
        expires_at: daysFromNow(1),
      },
      {
        title: 'Scheduled Overhead Water Tank Cleaning',
        body: 'Overhead water tanks for Block A will be cleaned tomorrow between 9:00 AM and 1:00 PM.\nWater supply will be temporarily suspended during this window.\nKindly store sufficient water beforehand.',
        category: 'maintenance',
        is_pinned: false,
        created_by: adminUser.id,
        created_at: hoursAgo(5),
        updated_at: hoursAgo(5),
        expires_at: daysFromNow(2),
      },
      {
        title: 'Community Yoga & Wellness Session',
        body: 'Join us for a relaxing community yoga and meditation session this Saturday at 6:30 AM on the Central Lawn.\nYoga mats will be provided. Refreshments served after the session.',
        category: 'event',
        is_pinned: false,
        created_by: adminUser.id,
        created_at: daysAgo(1),
        updated_at: daysAgo(1),
        expires_at: daysFromNow(5),
      },
      {
        title: 'Diesel Generator Routine Load Test (Completed)',
        body: 'The backup generator was tested yesterday at 3:00 PM. Power switchover test was successful with zero voltage drop across all blocks.',
        category: 'maintenance',
        is_pinned: false,
        created_by: adminUser.id,
        created_at: daysAgo(3),
        updated_at: daysAgo(3),
        expires_at: daysAgo(1), // Already expired
      },
    ];

    for (const n of noticesData) {
      await client.query(
        `INSERT INTO notices (title, body, category, is_pinned, created_by, created_at, updated_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [n.title, n.body, n.category, n.is_pinned, n.created_by, n.created_at, n.updated_at, n.expires_at]
      );
    }

    // 9. Insert 8 Documented Demo Complaints with Update Timelines
    console.log('[Seed] Inserting complaints and timeline updates...');
    const complaintsSeed = [
      {
        flat_id: flatRows[0].id,
        raised_by: residentRows[0].id,
        title: 'Main bathroom pipe leakage',
        description: 'Water leaking steadily under the sink cabinet, flooding the bathroom floor.',
        category: 'plumbing',
        priority: 'high',
        status: 'open',
        created_at: hoursAgo(3),
        updated_at: hoursAgo(3),
        resolved_at: null,
        updates: [],
      },
      {
        flat_id: flatRows[1].id,
        raised_by: residentRows[1].id,
        title: 'Frequent corridor circuit breaker trip',
        description: 'The corridor switchboard trips whenever high-power appliances are turned on.',
        category: 'electrical',
        priority: 'medium',
        status: 'in_progress',
        created_at: daysAgo(1, 2),
        updated_at: hoursAgo(6),
        resolved_at: null,
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Assigned to resident electrician Mr. Sharma.',
            created_at: daysAgo(1),
          },
          {
            author_id: adminUser.id,
            kind: 'comment',
            old_status: null,
            new_status: null,
            message: 'Electrician inspected the load; replacing MCB tomorrow morning.',
            created_at: hoursAgo(6),
          },
        ],
      },
      {
        flat_id: flatRows[2].id,
        raised_by: residentRows[2].id,
        title: 'Passenger Lift B1 stopping between 3rd and 4th floors',
        description: 'Lift jerked and stopped for 2 minutes before opening doors. Needs urgent inspection.',
        category: 'lift',
        priority: 'high',
        status: 'resolved',
        created_at: daysAgo(3),
        updated_at: hoursAgo(18),
        resolved_at: daysAgo(1),
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Emergency maintenance team dispatched.',
            created_at: daysAgo(2, 20),
          },
          {
            author_id: adminUser.id,
            kind: 'comment',
            old_status: null,
            new_status: null,
            message: 'Replaced faulty leveling sensor on 3rd floor.',
            created_at: daysAgo(1, 4),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'in_progress',
            new_status: 'resolved',
            message: 'Lift tested and certified safe for operation.',
            created_at: daysAgo(1),
          },
          {
            author_id: residentRows[2].id,
            kind: 'comment',
            old_status: null,
            new_status: null,
            message: 'Thank you for the quick fix! Working smoothly now.',
            created_at: hoursAgo(18),
          },
        ],
      },
      {
        flat_id: flatRows[3].id,
        raised_by: residentRows[3].id,
        title: 'CCTV camera blind spot near basement parking slot 12',
        description: 'The pillar obstructs the camera angle covering parking bay 12.',
        category: 'security',
        priority: 'low',
        status: 'closed',
        created_at: daysAgo(7),
        updated_at: daysAgo(3),
        resolved_at: daysAgo(4),
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Security vendor will adjust camera mounting bracket.',
            created_at: daysAgo(6),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'in_progress',
            new_status: 'resolved',
            message: 'Camera adjusted to cover bay 12 completely.',
            created_at: daysAgo(4),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'resolved',
            new_status: 'closed',
            message: 'Closed following resident confirmation.',
            created_at: daysAgo(3),
          },
        ],
      },
      {
        flat_id: flatRows[4].id,
        raised_by: residentRows[4].id,
        title: 'Garbage chute blockage on 2nd floor',
        description: 'Chute door jammed with oversized cartons; foul smell entering lobby.',
        category: 'cleaning',
        priority: 'medium',
        status: 'open',
        created_at: hoursAgo(5),
        updated_at: hoursAgo(5),
        resolved_at: null,
        updates: [],
      },
      {
        flat_id: flatRows[0].id,
        raised_by: residentRows[0].id,
        title: 'Unidentified vehicle parked in assigned slot A-101',
        description: 'A silver sedan (DL 04 AB 9821) has been parked in my designated spot since yesterday.',
        category: 'parking',
        priority: 'low',
        status: 'in_progress',
        created_at: daysAgo(2),
        updated_at: hoursAgo(8),
        resolved_at: null,
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Guard team checking visitor logs for vehicle owner.',
            created_at: daysAgo(1, 10),
          },
          {
            author_id: adminUser.id,
            kind: 'comment',
            old_status: null,
            new_status: null,
            message: 'Owner contacted, visitor of Flat 204. Moving vehicle by 1 PM.',
            created_at: hoursAgo(8),
          },
        ],
      },
      {
        flat_id: flatRows[5].id,
        raised_by: residentRows[5].id,
        title: 'Loud construction noise late at night',
        description: 'Hammering and drilling sounds coming from floor above past 11:30 PM.',
        category: 'noise',
        priority: 'medium',
        status: 'resolved',
        created_at: daysAgo(4),
        updated_at: daysAgo(3),
        resolved_at: daysAgo(3),
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Night security dispatched to stop work.',
            created_at: daysAgo(4, 1),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'in_progress',
            new_status: 'resolved',
            message: 'Work halted; contractor penalized as per society quiet hours policy.',
            created_at: daysAgo(3),
          },
        ],
      },
      {
        flat_id: flatRows[1].id,
        raised_by: residentRows[1].id,
        title: 'Gym treadmill display error code E-02',
        description: 'Treadmill #2 motor stops after 3 minutes and shows error code E-02.',
        category: 'other',
        priority: 'low',
        status: 'closed',
        created_at: daysAgo(10),
        updated_at: daysAgo(7),
        resolved_at: daysAgo(8),
        updates: [
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'open',
            new_status: 'in_progress',
            message: 'Gym equipment technician scheduled for Monday.',
            created_at: daysAgo(9),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'in_progress',
            new_status: 'resolved',
            message: 'Motor belt replaced and calibrated.',
            created_at: daysAgo(8),
          },
          {
            author_id: adminUser.id,
            kind: 'status_change',
            old_status: 'resolved',
            new_status: 'closed',
            message: 'Tested and closed.',
            created_at: daysAgo(7),
          },
        ],
      },
    ];

    for (const c of complaintsSeed) {
      const cRes = await client.query(
        `INSERT INTO complaints (flat_id, raised_by, title, description, category, priority, status, created_at, updated_at, resolved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          c.flat_id,
          c.raised_by,
          c.title,
          c.description,
          c.category,
          c.priority,
          c.status,
          c.created_at,
          c.updated_at,
          c.resolved_at,
        ]
      );
      const complaintId = cRes.rows[0].id;

      for (const u of c.updates) {
        await client.query(
          `INSERT INTO complaint_updates (complaint_id, author_id, kind, old_status, new_status, message, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [complaintId, u.author_id, u.kind, u.old_status, u.new_status, u.message, u.created_at]
        );
      }
    }

    await client.query('COMMIT');
    console.log('[Seed] Seeding completed successfully!');
    console.log(`[Seed] Created: 6 flats, 9 users, 6 passes, ${visitsData.length} visits, ${noticesData.length} notices, ${complaintsSeed.length} complaints.`);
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
      console.log('[Seed] Process finished.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Aborted with error.');
      process.exit(1);
    });
}
