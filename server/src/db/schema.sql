-- Smart Society Management System Schema
-- PostgreSQL DDL

-- 1. Flats Table
CREATE TABLE IF NOT EXISTS flats (
    id SERIAL PRIMARY KEY,
    block VARCHAR(20) NOT NULL,
    number VARCHAR(20) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_block_number UNIQUE (block, number)
);

-- 2. Users Table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'resident', 'guard')),
    flat_id INTEGER REFERENCES flats(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Passes Table (Pre-approved Visitor Passes)
CREATE TABLE IF NOT EXISTS passes (
    id SERIAL PRIMARY KEY,
    resident_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    flat_id INTEGER NOT NULL REFERENCES flats(id) ON DELETE CASCADE,
    visitor_name VARCHAR(100) NOT NULL,
    visitor_phone VARCHAR(20),
    purpose VARCHAR(255),
    code VARCHAR(6) UNIQUE NOT NULL,
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_to TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'cancelled')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Visits Table (Entry / Exit Logs & Walk-in Records)
CREATE TABLE IF NOT EXISTS visits (
    id SERIAL PRIMARY KEY,
    flat_id INTEGER NOT NULL REFERENCES flats(id) ON DELETE CASCADE,
    pass_id INTEGER REFERENCES passes(id) ON DELETE SET NULL,
    visitor_name VARCHAR(100) NOT NULL,
    visitor_phone VARCHAR(20),
    purpose VARCHAR(255),
    type VARCHAR(20) NOT NULL CHECK (type IN ('pre_approved', 'walk_in')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'inside', 'exited', 'expired')),
    logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    entry_time TIMESTAMP WITH TIME ZONE,
    exit_time TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance & quick lookups
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_flat_id ON users(flat_id);
CREATE INDEX IF NOT EXISTS idx_passes_code ON passes(code);
CREATE INDEX IF NOT EXISTS idx_passes_flat_id ON passes(flat_id);
CREATE INDEX IF NOT EXISTS idx_passes_status ON passes(status);
CREATE INDEX IF NOT EXISTS idx_visits_flat_id ON visits(flat_id);
CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);
CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_pass_id ON visits(pass_id);

-- Additive migration fixes for optional phone numbers
ALTER TABLE passes ALTER COLUMN visitor_phone DROP NOT NULL;
ALTER TABLE visits ALTER COLUMN visitor_phone DROP NOT NULL;

-- 5. Notices Table
CREATE TABLE IF NOT EXISTS notices (
    id SERIAL PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    body TEXT NOT NULL,
    category VARCHAR(20) NOT NULL CHECK (category IN ('general', 'maintenance', 'event', 'emergency')),
    is_pinned BOOLEAN DEFAULT FALSE NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NULL
);

-- 6. Notice Reads Table (User Read Tracking)
CREATE TABLE IF NOT EXISTS notice_reads (
    notice_id INTEGER NOT NULL REFERENCES notices(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (notice_id, user_id)
);

-- Indexes for notices and notice reads
CREATE INDEX IF NOT EXISTS idx_notices_created_at ON notices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notices_is_pinned ON notices(is_pinned);
CREATE INDEX IF NOT EXISTS idx_notices_expires_at ON notices(expires_at);
CREATE INDEX IF NOT EXISTS idx_notice_reads_user_id ON notice_reads(user_id);

-- 7. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
    id SERIAL PRIMARY KEY,
    flat_id INTEGER NOT NULL REFERENCES flats(id) ON DELETE CASCADE,
    raised_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(30) NOT NULL CHECK (category IN ('plumbing', 'electrical', 'lift', 'security', 'cleaning', 'parking', 'noise', 'other')),
    priority VARCHAR(20) NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE
);

-- 8. Complaint Updates Table (Timeline of comments and status changes)
CREATE TABLE IF NOT EXISTS complaint_updates (
    id SERIAL PRIMARY KEY,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('comment', 'status_change')),
    old_status VARCHAR(20) CHECK (old_status IS NULL OR old_status IN ('open', 'in_progress', 'resolved', 'closed')),
    new_status VARCHAR(20) CHECK (new_status IS NULL OR new_status IN ('open', 'in_progress', 'resolved', 'closed')),
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for complaints and complaint updates
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_raised_by ON complaints(raised_by);
CREATE INDEX IF NOT EXISTS idx_complaints_flat_id ON complaints(flat_id);
CREATE INDEX IF NOT EXISTS idx_complaint_updates_complaint_id ON complaint_updates(complaint_id);

-- 9. Push Subscriptions Table (Web Push VAPID)
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT UNIQUE NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_success_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON push_subscriptions(user_id);

-- 10. Delivery Auto-Approval Rules Table
CREATE TABLE IF NOT EXISTS delivery_rules (
    id SERIAL PRIMARY KEY,
    flat_id INTEGER NOT NULL REFERENCES flats(id) ON DELETE CASCADE,
    resident_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company VARCHAR(50) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_delivery_rules_flat_company ON delivery_rules(flat_id, company);
CREATE INDEX IF NOT EXISTS idx_delivery_rules_expires_at ON delivery_rules(expires_at);

-- Additive columns on visits for delivery company & auto-approval tracking
ALTER TABLE visits ADD COLUMN IF NOT EXISTS company TEXT NULL;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS auto_approved BOOLEAN NOT NULL DEFAULT FALSE;

