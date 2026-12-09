import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // V commits weekly digests to content/digests; bundle them with the routes that read them.
  outputFileTracingIncludes: {
    "/api/pull-from-v": ["./content/digests/**"],
    "/api/me": ["./content/digests/**"],
  },
};

export default nextConfig;
