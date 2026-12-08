import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone to get a small self-contained server.
  // Normal `npm run dev` / `npm run build` are unaffected (standalone can fail on Windows).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};

export default nextConfig;
