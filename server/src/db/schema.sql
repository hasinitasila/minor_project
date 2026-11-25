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
