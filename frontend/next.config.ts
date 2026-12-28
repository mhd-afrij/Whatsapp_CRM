import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      { source: "/register", destination: "/login", permanent: false },
      { source: "/signup", destination: "/login", permanent: false },
      { source: "/sign-up", destination: "/login", permanent: false },
    ];
  },
};

export default nextConfig;
