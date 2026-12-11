import type { NextConfig } from 'next';
const config: NextConfig = { devIndicators: false, outputFileTracingRoot: process.cwd(), outputFileTracingIncludes:{'/api/admin/analytics/migrate':['./migrations/002_analytics_v2.sql']}, distDir: process.env.NODE_ENV==='development'?'.next-dev':'.next' };
export default config;
