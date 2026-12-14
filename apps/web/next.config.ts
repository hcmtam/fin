import type { NextConfig } from "next";

// GitHub Pages serves the site from /fin; locally and in tests it is served from /.
const basePath = process.env.NEXT_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
};

export default nextConfig;
