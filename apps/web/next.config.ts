import type { NextConfig } from "next";

// GitHub Pages serves the site from /fin; locally and in tests it is served from /.
const basePath = process.env.NEXT_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  // the browser builds its own URLs for files in public/ (the OBIS tiles), so it needs the path too
  env: { NEXT_PUBLIC_BASE_PATH: basePath ?? "" },
};

export default nextConfig;
