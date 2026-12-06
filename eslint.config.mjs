import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Prototype เป็น HTML/CSS/JS เดี่ยว ๆ ไม่ได้อยู่ใน build ของ Next
    "prototype/**",
  ]),
]);

export default eslintConfig;
