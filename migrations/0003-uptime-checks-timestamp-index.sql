-- Lets the daily retention DELETE on uptime_checks use an index instead of
-- scanning (and billing D1 rows read for) the whole 7-day log.
-- Apply: pnpm exec wrangler d1 execute sodops-db --remote --file migrations/0003-uptime-checks-timestamp-index.sql
CREATE INDEX IF NOT EXISTS idx_uptime_checks_timestamp ON uptime_checks(timestamp);
