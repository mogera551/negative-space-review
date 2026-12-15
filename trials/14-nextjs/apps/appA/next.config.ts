import type { NextConfig } from 'next'
const nextConfig: NextConfig = {
  cacheComponents: true,
  async headers() { return [{ source: '/:path*', headers: [{ key: 'x-cfg-header', value: '1' }] }] },
  async redirects() { return [{ source: '/cfg-redirect', destination: '/', permanent: false }] },
  async rewrites() {
    return {
      beforeFiles: [{ source: '/bf-src', destination: '/api/p/bf-dst' }],
      afterFiles: [{ source: '/rwsrc', destination: '/news' }],
      fallback: [],
    }
  },
}
export default nextConfig
