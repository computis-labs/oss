import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";

export default defineConfig({
  extends: [core],
  jsPlugins: [
    ...antiSlop.jsPlugins,
    "./oxlint-plugins/no-manual-effect-runtime-in-tests.ts",
    "./oxlint-plugins/no-single-use-helpers.ts",
    "./oxlint-plugins/no-discarded-iife.ts",
    "./oxlint-plugins/prefer-when-defined.ts",
    "./oxlint-plugins/return-types-by-branch.ts",
    "./oxlint-plugins/require-named-generator.ts",
    "./oxlint-plugins/no-direct-tag-access.ts",
    "./oxlint-plugins/anti-slop-core.ts",
    "./oxlint-plugins/anti-slop-effect.ts",
    "./oxlint-plugins/require-tagged-error-code.ts",
    "./oxlint-plugins/no-unknown-narrowing.ts",
    "./oxlint-plugins/no-test-imports.ts",
    "./oxlint-plugins/no-let.ts",
    "./oxlint-plugins/no-effect-module-alias.ts",
    "./oxlint-plugins/prefer-early-return.ts",
  ],
  options: { typeAware: true, typeCheck: true },
  overrides: [
    {
      files: [
        "packages/effect-xml/**",
        "packages/effect-md/**",
        "packages/effect-pdf/**",
        "packages/effect-github/**",
        "packages/effect-eval/**",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: [
                  "@computis/**",
                  "!@computis/effect-xml",
                  "!@computis/effect-xml/**",
                  "!@computis/effect-md",
                  "!@computis/effect-md/**",
                  "!@computis/effect-pdf",
                  "!@computis/effect-pdf/**",
                  "!@computis/effect-github",
                  "!@computis/effect-github/**",
                  "!@computis/effect-eval",
                  "!@computis/effect-eval/**",
                ],
                message:
                  "A public package imports only the public packages: effect-xml, effect-md, effect-pdf, effect-github, effect-eval.",
              },
            ],
          },
        ],
      },
    },
    {
      excludeFiles: [
        "packages/effect-xml/src/bin.ts",
        "packages/effect-md/src/bin.ts",
        "packages/effect-pdf/src/worker.ts",
        "packages/effect-github/src/action.ts",
      ],
      files: [
        "packages/effect-xml/src/**",
        "packages/effect-md/src/**",
        "packages/effect-pdf/src/**",
        "packages/effect-github/src/**",
        "packages/effect-eval/src/**",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: [
                  "@computis/**",
                  "!@computis/effect-xml",
                  "!@computis/effect-xml/**",
                  "!@computis/effect-md",
                  "!@computis/effect-md/**",
                  "!@computis/effect-pdf",
                  "!@computis/effect-pdf/**",
                  "!@computis/effect-github",
                  "!@computis/effect-github/**",
                  "!@computis/effect-eval",
                  "!@computis/effect-eval/**",
                ],
                message:
                  "A public package imports only the public packages: effect-xml, effect-md, effect-pdf, effect-github, effect-eval.",
              },
              {
                group: ["@effect/platform-*", "@effect/platform-*/**"],
                message:
                  "A public package runs on any Effect platform: only its entry file loads one, and the caller provides the services.",
              },
              {
                group: ["node:*"],
                message:
                  "A public package runs on any Effect platform: take files, paths and processes from the Effect services instead of Node built-ins.",
              },
            ],
          },
        ],
      },
    },
    {
      files: ["**/*.{spec,test}.{ts,tsx}"],
      rules: {
        "anti-slop/no-unknown-parameters": "off",
        "anti-slop/no-unsafe-dictionary-type": "off",
      },
    },
    {
      excludeFiles: ["**/*.{spec,test}.{ts,tsx}"],
      files: ["packages/**/*.{ts,tsx}"],
      rules: { "narrowing-policy/no-unknown-narrowing": "error" },
    },
    {
      files: ["packages/**/*.{ts,tsx}"],
      rules: { "test-boundary/no-test-imports": "error" },
    },
    {
      files: ["packages/effect-eval/src/index.ts"],
      rules: { "oxc/no-barrel-file": "off" },
    },
    {
      files: ["**/*.{test,spec,fixtures}.{ts,tsx}"],
      rules: {
        "generator-policy/require-named-generator": [
          "error",
          { allowUnnamedGenerators: true },
        ],
      },
    },
    {
      files: ["**/*.{test,spec,fixtures}.{ts,tsx}"],
      rules: { "effect-test-policy/no-manual-effect-runtime": "error" },
    },
    {
      excludeFiles: ["**/*.d.ts"],
      files: ["packages/**/*.{ts,tsx}"],
      rules: { "helper-policy/no-single-use-helpers": "error" },
    },
    {
      files: ["packages/**/*.test.{ts,tsx}", "packages/**/tests/**/*.{ts,tsx}"],
      rules: {
        "helper-policy/no-single-use-helpers": [
          "error",
          { checkConstants: false },
        ],
      },
    },
    {
      excludeFiles: [
        "**/*.{bench,e2e,fixtures,spec,stories,test}.{ts,tsx}",
        "**/{bench,e2e,fixtures,test,tests}/**",
      ],
      files: ["**/*.{ts,tsx,js,jsx,mjs}"],
      rules: { "control-flow-policy/no-ternary-arrow-body": "error" },
    },
  ],
  plugins: ["typescript", "effecttsgo"],
  rules: {
    "anti-slop-core/max-ternary-depth": ["error", { maxDepth: 2 }],
    "anti-slop-core/no-conditional-spread": "error",
    "anti-slop-core/no-in-operator": "error",
    "anti-slop-effect/no-manual-effect-error-tag": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
    "anti-slop-effect/no-manual-tagged-type": "error",
    "anti-slop-effect/no-reprovide-ambient-service": "error",
    "anti-slop-effect/prefer-effect-match": "error",
    "anti-slop-effect/prefer-tagged-error-handling": "error",
    "anti-slop/no-array-filter-map": "error",
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-reduce-accumulator-copy": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-runtime-typeof": ["error", { allowInTypeGuards: true }],
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-readable-spacing": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "control-flow-policy/prefer-early-return": "error",
    "effect-import-policy/no-effect-module-alias": "error",
    "effect-tag-policy/no-direct-tag-access": "error",
    "effecttsgo/any-unknown-in-error-context": "off",
    "effecttsgo/class-self-mismatch": "off",
    "effecttsgo/duplicate-package": "off",
    "effecttsgo/effect-fn-implicit-any": "off",
    "effecttsgo/error-payload-shadows-name": "off",
    "effecttsgo/experimental-api-usage": "off",
    "effecttsgo/floating-effect": "off",
    "effecttsgo/floating-effect-in-vitest": "off",
    "effecttsgo/generic-effect-services": "off",
    "effecttsgo/missing-effect-context": "off",
    "effecttsgo/missing-effect-error": "off",
    "effecttsgo/missing-layer-context": "off",
    "effecttsgo/missing-return-yield-star": "off",
    "effecttsgo/missing-star-in-yield-effect-gen": "off",
    "effecttsgo/non-object-effect-service-type": "off",
    "effecttsgo/obsolete-match-import": "off",
    "effecttsgo/obsolete-schema-import": "off",
    "effecttsgo/outdated-api": "off",
    "effecttsgo/overridden-schema-constructor": "off",
    "effecttsgo/promise-in-effect-success": "off",
    "effecttsgo/schema-class-missing-brand": "off",
    "effecttsgo/schema-class-object-literal": "off",
    "effecttsgo/schema-literal-non-finite": "off",
    "effecttsgo/schema-opaque-instance-member": "off",
    "effecttsgo/unsafe-effect-type-assertion": "off",
    "effecttsgo/unstable-api-usage": "off",
    "error-code-policy/require-tagged-error-code": "error",
    "func-names": "off",
    "function-policy/no-discarded-iife": "error",
    "generator-policy/require-named-generator": "error",
    "jsdoc/check-tag-names": [
      "error",
      { definedTags: ["effect-leakable-service"] },
    ],
    "no-shadow": ["error", { allow: ["it"] }],
    "object-policy/prefer-when-defined": "error",
    "return-type-policy/by-branch": "error",
    "typescript/consistent-indexed-object-style": "off",
    "typescript/no-floating-promises": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/only-throw-error": [
      "error",
      {
        allow: [
          {
            from: "package",
            name: "Redirect",
            package: "@tanstack/router-core",
          },
        ],
      },
    ],
    "unicorn/consistent-function-scoping": "off",
    "unicorn/no-immediate-mutation": "off",
    "unicorn/prefer-reflect-apply": "off",
    "unicorn/throw-new-error": "off",
    "variable-policy/no-let": "error",
  },
});
