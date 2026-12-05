// Database schema. Applied automatically (idempotently) on first use, so a fresh
// D1 database needs no manual setup. To change the schema, append a new entry to
// MIGRATIONS — never edit an entry that has already shipped.
export const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      domain TEXT NOT NULL UNIQUE,            -- normalized host without "www."
      website_url TEXT NOT NULL,
      name TEXT,                              -- only when reliably identified
      name_source TEXT,                       -- schema | og:site_name | manual
      contact_email TEXT,
      marketing_consent INTEGER NOT NULL DEFAULT 0,
      marketing_consent_at TEXT,
      outreach_status TEXT NOT NULL DEFAULT 'not_contacted',
      report_requested INTEGER NOT NULL DEFAULT 0,
      first_seen_at TEXT NOT NULL,
      last_audited_at TEXT,
      info_json TEXT                          -- extracted public business info (phone, address, socials)
    )`,
    `CREATE TABLE IF NOT EXISTS audits (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id),
      public_token TEXT NOT NULL UNIQUE,      -- unguessable token used in /report/<token>
      requested_url TEXT NOT NULL,
      email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',  -- queued | running | complete | failed
      stage TEXT,                             -- current step, for progress display
      progress INTEGER NOT NULL DEFAULT 0,    -- 0-100
      message TEXT,
      error TEXT,
      overall_score INTEGER,
      score_technical INTEGER,
      score_content INTEGER,
      score_authority INTEGER,
      score_ai_visibility INTEGER,
      score_competitive INTEGER,
      category_json TEXT,                     -- per-category detail (tested weight, limited data flags)
      top_findings_json TEXT,                 -- the three findings shown publicly
      summary TEXT,
      rubric_version TEXT,
      ai_status TEXT NOT NULL DEFAULT 'pending', -- pending | complete | failed | not_configured | skipped
      ai_error TEXT,
      ai_model TEXT,
      ai_input_tokens INTEGER,
      ai_output_tokens INTEGER,
      email_status TEXT NOT NULL DEFAULT 'pending', -- pending | sent | failed | not_configured
      email_error TEXT,
      pages_crawled INTEGER,
      crawl_json TEXT,                        -- crawl summary (pages, robots, sitemap) for admins
      ip_hash TEXT,
      created_at TEXT NOT NULL,
      started_at TEXT,
      completed_at TEXT,
      duration_ms INTEGER
    )`,
    `CREATE INDEX IF NOT EXISTS idx_audits_business ON audits(business_id, created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_audits_status ON audits(status)`,
    `CREATE TABLE IF NOT EXISTS audit_findings (
      id TEXT PRIMARY KEY,
      audit_id TEXT NOT NULL REFERENCES audits(id),
      check_id TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL,                   -- pass | partial | fail | not_tested
      severity TEXT NOT NULL,                 -- high | medium | low | info
      points REAL,
      max_points REAL,
      evidence TEXT,
      source_url TEXT,
      recommendation TEXT,
      verification TEXT NOT NULL              -- automated | ai_interpreted | not_tested
    )`,
    `CREATE INDEX IF NOT EXISTS idx_findings_audit ON audit_findings(audit_id)`,
    `CREATE TABLE IF NOT EXISTS report_requests (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id),
      audit_id TEXT NOT NULL REFERENCES audits(id),
      name TEXT NOT NULL,
      business_name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT,
      status TEXT NOT NULL DEFAULT 'new',     -- new | in_progress | delivered | declined
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS outreach_events (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id),
      status TEXT NOT NULL,
      contact_date TEXT,
      notes TEXT,
      follow_up_date TEXT,
      follow_up_notes TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_outreach_business ON outreach_events(business_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS business_notes (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      created_by TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      business_name TEXT,
      website TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,                     -- audit_complete | audit_failed | report_request | email_failed | contact
      title TEXT NOT NULL,
      body TEXT,
      business_id TEXT,
      audit_id TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      emailed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at)`,
    `CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,            -- pbkdf2-sha256$<iterations>$<salt>$<hash>
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL,
      last_login_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,            -- SHA-256 of the cookie value; the raw token is never stored
      admin_id TEXT NOT NULL REFERENCES admins(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT NOT NULL,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL,
      PRIMARY KEY (key, window_start)
    )`,
    `CREATE TABLE IF NOT EXISTS email_suppressions (
      email TEXT PRIMARY KEY,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ],
];

export const SCHEMA_VERSION = MIGRATIONS.length;
