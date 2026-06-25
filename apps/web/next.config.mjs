/** @type {import("next").NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // pnpm uses symlinks; resolving real paths avoids webpack walking the entire store.
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
