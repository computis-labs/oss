import { defineConfig } from "vitest/config";

const noJitTest = "tests/no-jit.test.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          exclude: [noJitTest],
          include: ["tests/**/*.test.ts"],
          isolate: false,
          name: "shared",
        },
      },
      {
        test: {
          include: [noJitTest],
          isolate: true,
          name: "no-jit",
        },
      },
    ],
  },
});
