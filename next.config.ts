import type { NextConfig } from 'next';
const config: NextConfig = { devIndicators: false, outputFileTracingRoot: process.cwd(), outputFileTracingIncludes:{'/api/admin/history/migrate':['./migrations/003_private_history.sql','./migrations/004_owner_outcome_archives.sql'],'/api/admin/analytics/migrate':['./migrations/002_analytics_v2.sql']}, distDir: process.env.NODE_ENV==='development'?'.next-dev':'.next' };
export default config;
