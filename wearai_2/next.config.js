/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      // Serve the WearAI web app (public/index.html) at the site root.
      beforeFiles: [{ source: "/", destination: "/index.html" }],
    };
  },
  async headers() {
    return [
      { source: "/webapp/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
    ];
  },
};

module.exports = nextConfig;
