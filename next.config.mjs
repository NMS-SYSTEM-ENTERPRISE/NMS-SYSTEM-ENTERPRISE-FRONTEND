/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactCompiler: true,
  poweredByHeader: false,
  // No AGENTS.md from the development server
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The development server answers other PCs only on the addresses listed here (blank page without it)
  ...(process.env.NODE_ENV === 'development' && { allowedDevOrigins: ['192.168.10.38'] }),
  // Pictures are sent as they are. The converter (/_next/image) answers without a login and had security problems
  images: { unoptimized: true },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
      ],
    },
  ],
  // devIndicators: {
  //   buildActivity: true,
  //   appIsrStatus: true,
  // },
};

export default nextConfig;
