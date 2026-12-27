import path from "node:path";

import { definePlugin, defineRule } from "@oxlint/plugins";
import type { Context, ESTree } from "@oxlint/plugins";

import { isRecord, isString } from "./predicates.ts";

const exits = (statement: ESTree.Statement): boolean => {
  if (
    statement.type === "ReturnStatement" ||
    statement.type === "ThrowStatement" ||
    statement.type === "ContinueStatement"
  ) {
    return true;
  }

  if (statement.type === "IfStatement") {
    return (
      statement.alternate !== null &&
      exits(statement.consequent) &&
      exits(statement.alternate)
    );
  }

  if (statement.type === "SwitchStatement") {
    return (
      statement.cases.some((switchCase) => switchCase.test === null) &&
      statement.cases.every(
        (switchCase) =>
          switchCase.consequent.length === 0 ||
          endsInExit(switchCase.consequent)
      )
    );
  }

  return statement.type === "BlockStatement" && endsInExit(statement.body);
};

const endsInExit = (statements: readonly ESTree.Statement[]): boolean => {
  const last = statements.at(-1);

  return last !== undefined && exits(last);
};

const isGuard = (statement: ESTree.Statement) =>
  statement.type === "IfStatement" &&
  statement.alternate === null &&
  exits(statement.consequent);

const preferEarlyReturn = defineRule({
  create: (context) => ({
    IfStatement: (node: ESTree.IfStatement) => {
      if (
        node.alternate !== null ||
        node.consequent.type !== "BlockStatement" ||
        exits(node.consequent)
      ) {
        return;
      }

      const guard = node.consequent.body.find(isGuard);

      if (guard === undefined) {
        return;
      }

      context.report({ messageId: "nestedGuard", node: guard });
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow a guard clause nested in an `if` block that falls through. Lift the guard so the main path stays flat.",
    },
    messages: {
      nestedGuard:
        "Lift this guard out of the enclosing `if`: join both conditions into one top-level guard, or return early on the opposite condition, so the main path stays flat.",
    },
    schema: [],
    type: "suggestion",
  },
});

const unwrapExpression = (node: ESTree.Node): ESTree.Node =>
  node.type === "ParenthesizedExpression" ||
  node.type === "TSAsExpression" ||
  node.type === "TSSatisfiesExpression"
    ? unwrapExpression(node.expression)
    : node;

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter(isString) : [];

const scopeSchema = {
  additionalProperties: false,
  properties: {
    folders: { items: { type: "string" }, type: "array" },
    imports: { items: { type: "string" }, type: "array" },
  },
  type: "object",
} as const;

const inScope = (context: Context) => {
  const [scope] = context.options;

  if (!isRecord(scope)) {
    return true;
  }

  const parents = path
    .dirname(path.relative(context.cwd, context.filename))
    .split(path.sep);

  if (strings(scope.folders).some((folder) => parents.includes(folder))) {
    return true;
  }

  return context.sourceCode.ast.body.some(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      strings(scope.imports).some(
        (name) =>
          statement.source.value === name ||
          statement.source.value.startsWith(`${name}/`)
      )
  );
};

const wholeBody = ({ body }: ESTree.ArrowFunctionExpression): ESTree.Node => {
  if (body.type !== "BlockStatement") {
    return unwrapExpression(body);
  }

  const [statement, ...rest] = body.body;

  return statement?.type === "ReturnStatement" &&
    statement.argument !== null &&
    rest.length === 0
    ? unwrapExpression(statement.argument)
    : body;
};

const operandCount = (node: ESTree.Node): number => {
  const expression = unwrapExpression(node);

  return expression.type === "LogicalExpression" && expression.operator !== "??"
    ? operandCount(expression.left) + operandCount(expression.right)
    : 1;
};

const noTernaryArrowBody = defineRule({
  create: (context) => ({
    ArrowFunctionExpression: (node: ESTree.ArrowFunctionExpression) => {
      if (
        wholeBody(node).type === "ConditionalExpression" &&
        inScope(context)
      ) {
        context.report({ messageId: "ternaryBody", node: node.body });
      }
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow an arrow function whose whole body is a ternary. Write the body with braces, an `if` and early returns.",
    },
    messages: {
      ternaryBody:
        "Write this arrow function with braces: replace the ternary with an `if` and early returns.",
    },
    schema: [scopeSchema],
    type: "suggestion",
  },
});

const noLogicalArrowBody = defineRule({
  create: (context) => ({
    ArrowFunctionExpression: (node: ESTree.ArrowFunctionExpression) => {
      if (operandCount(wholeBody(node)) >= 3 && inScope(context)) {
        context.report({ messageId: "logicalBody", node: node.body });
      }
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow an arrow function whose whole body is an `&&` / `||` expression of three or more operands. Write the body with braces and early returns.",
    },
    messages: {
      logicalBody:
        "Write this arrow function with braces: return early on each condition that settles the answer, and return the last one.",
    },
    schema: [scopeSchema],
    type: "suggestion",
  },
});

export default definePlugin({
  meta: { name: "control-flow-policy" },
  rules: {
    "no-logical-arrow-body": noLogicalArrowBody,
    "no-ternary-arrow-body": noTernaryArrowBody,
    "prefer-early-return": preferEarlyReturn,
  },
});
