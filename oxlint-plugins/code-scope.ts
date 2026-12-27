import path from "node:path";

import type { Context, Options } from "@oxlint/plugins";

import { isRecord, isString } from "./predicates.ts";

export interface CodeScope {
  readonly folders: readonly string[];
  readonly imports: readonly string[];
}

const strings = (value: unknown): readonly string[] => {
  if (Array.isArray(value)) {
    return value.filter((entry) => isString(entry));
  }

  return [];
};

export const codeScopeSchema = {
  additionalProperties: false,
  properties: {
    folders: { items: { type: "string" }, type: "array" },
    imports: { items: { type: "string" }, type: "array" },
  },
  type: "object",
} as const;

export const codeScopeOf = (
  value: Options[number] | undefined
): CodeScope | undefined => {
  if (isRecord(value)) {
    return { folders: strings(value.folders), imports: strings(value.imports) };
  }

  return undefined;
};

export const isInCodeScope = (context: Context, scope: CodeScope) => {
  const parents = path
    .dirname(path.relative(context.cwd, context.physicalFilename))
    .split(path.sep);

  return (
    scope.folders.some((folder) => parents.includes(folder)) ||
    context.sourceCode.ast.body.some(
      (statement) =>
        statement.type === "ImportDeclaration" &&
        scope.imports.some(
          (name) =>
            statement.source.value === name ||
            statement.source.value.startsWith(`${name}/`)
        )
    )
  );
};
