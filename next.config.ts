import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/p/**' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/places/**' },
      // Google Places photo proxy (our /api/places/photo) returns 302 to signed URIs;
      // they are same-origin or lh3, both handled above. The proxy itself is local.
    ],
  },
};

export default nextConfig;