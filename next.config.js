/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // The SQLite binary is loaded at run time, so include it explicitly.
  outputFileTracingIncludes: { "/api/**/*": ["./node_modules/better-sqlite3/prebuilds/**"] },
  outputFileTracingExcludes: { "/*": ["./data/**"] },
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "microphone=(self), geolocation=(self), camera=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
