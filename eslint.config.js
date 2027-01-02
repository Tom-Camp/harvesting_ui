import js from "@eslint/js";
import reactPlugin from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["build/", ".react-router/", "node_modules/"] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooks,
    },
    settings: {
      react: { version: "detect" },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },

  // Plain Node files, which TypeScript doesn't check
  {
    files: ["env.js", "server.js", "server.test.js"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", setTimeout: "readonly", URL: "readonly" },
    },
  },

  {
    files: ["app/**/*.test.js"],
    languageOptions: {
      globals: { FormData: "readonly", Response: "readonly", URLSearchParams: "readonly" },
    },
  },

  // Loader/action return values are serialised to the browser. Never return
  // the session bearer token from them — it lives in the httpOnly cookie.
  {
    files: ["app/routes/**/*.{ts,tsx}", "app/root.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ExportNamedDeclaration > FunctionDeclaration[id.name=/^(loader|action)$/] ReturnStatement > :matches(ObjectExpression, CallExpression > ObjectExpression) > Property[key.name=/^(token|access_token)$/]",
          message:
            "Do not return a token from a loader/action: route data is serialised into the page HTML and readable by client JS.",
        },
      ],
    },
  }
);
