/** @type {import('next').NextConfig} */
const nextConfig = {
  // `NEXT_DIST_DIR` lets a production build live beside the dev server's `.next` folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // better-sqlite3 is a native module: keep it out of the bundle.
  serverExternalPackages: ['better-sqlite3'],
};
export default nextConfig;
