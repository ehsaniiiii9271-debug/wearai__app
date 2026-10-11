/** @type {import('next').NextConfig} */
const nextConfig = {
  // No rewrites: "/" is a real page (pages/index.js), and the SPA shell is
  // emitted by pages/_document.js. An earlier rewrite from "/" to
  // "/index.html" resolved locally but 404'd on Vercel, where a static
  // public/index.html is not served once a page claims the same path.
  async headers() {
    return [
      { source: "/webapp/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    ];
  },
};

module.exports = nextConfig;
