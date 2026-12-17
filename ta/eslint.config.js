import js from "@eslint/js";
import oxlint from "eslint-plugin-oxlint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended, // non-type-aware only; Oxlint owns type-aware
      reactHooks.configs.flat.recommended, // keeps the newer v7 compiler-based rules
      reactRefresh.configs.vite,
    ],
    languageOptions: { ecmaVersion: "latest", globals: globals.browser },
    // Oxlint owns react/exhaustive-deps, so the `eslint-disable-line react-hooks/exhaustive-deps`
    // comments in the code are read by Oxlint and would look unused to ESLint
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      // Supabase rows are untyped JSON documents; `any` is the deliberate convention for them
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
  // the portal's Tremor templates (src/portal/<template>/src) are upstream code: their own style is kept as is
  {
    files: ["src/portal/*/src/**/*.{ts,tsx}", "src/portal/*/public/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-empty-object-type": "off",
      "no-case-declarations": "off",
      "prefer-const": "off",
    },
  },
  // MUST be last: disables every rule already enabled in .oxlintrc.json
  ...oxlint.buildFromOxlintConfigFile("./.oxlintrc.json", {
    typeAware: true,
  }),
]);
