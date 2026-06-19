import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // Allow larger payloads for video processing
  experimental: {},
};

export default nextConfig;
