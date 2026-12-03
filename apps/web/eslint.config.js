import js from "@eslint/js";
import i18next from "eslint-plugin-i18next";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "playwright-report", "test-results"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    ignores: [
      "src/features/**/mocks.ts",
      "src/features/**/nav.ts",
      "src/features/**/routes.tsx",
      "src/features/**/*.test.{ts,tsx}",
    ],
    plugins: {
      i18next,
    },
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-text-only",
          "jsx-attributes": {
            include: ["placeholder", "title", "aria-label", "alt"],
            exclude: ["className", "id", "name", "type", "to", "href", "role", "variant", "size", "data-*"],
          },
          words: {
            exclude: [
              "^[0-9!-/:-@\\[-`{-~·—–→×\\s]+$",
              "^[A-Z0-9_]+$",
            ],
          },
        },
      ],
    },
  },
);
