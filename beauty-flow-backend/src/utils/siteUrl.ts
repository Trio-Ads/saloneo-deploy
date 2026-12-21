/** Public site origin, no trailing slash. Read at call time (dotenv runs after imports); the apex 301s to www, which drops POST bodies. */
export const siteUrl = () => (process.env.FRONTEND_URL || 'https://www.saloneo.app').replace(/\/$/, '').replace('://saloneo.app', '://www.saloneo.app');
