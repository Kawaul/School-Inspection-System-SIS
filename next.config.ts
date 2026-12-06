import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // คำร้องขอคืนคะแนนแนบรูปได้ถึง 5 MB (ค่าเริ่มต้นของ Server Action คือ 1 MB)
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
