/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { typedRoutes: true },
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  async redirects() {
    return [
      { source: '/privacy-policy', destination: '/privacy-policy.html', permanent: true },
      { source: '/terms-and-conditions', destination: '/terms-and-conditions.html', permanent: true }
    ];
  }
};

export default nextConfig;
