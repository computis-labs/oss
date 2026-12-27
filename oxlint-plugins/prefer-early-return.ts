import { definePlugin, defineRule } from "@oxlint/plugins";
import type { Context, ESTree } from "@oxlint/plugins";

import { codeScopeOf, codeScopeSchema, isInCodeScope } from "./code-scope.ts";
import { ternaryBodyFix } from "./ternary-body-fix.ts";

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

const unwrapExpression = (node: ESTree.Node): ESTree.Node => {
  if (
    node.type === "ParenthesizedExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSSatisfiesExpression"
  ) {
    return unwrapExpression(node.expression);
  }

  return node;
};

const inScope = (context: Context) => {
  const scope = codeScopeOf(context.options[0]);

  return scope === undefined || isInCodeScope(context, scope);
};

const wholeBody = ({ body }: ESTree.ArrowFunctionExpression): ESTree.Node => {
  if (body.type !== "BlockStatement") {
    return body;
  }

  const [statement, ...rest] = body.body;

  if (
    statement?.type !== "ReturnStatement" ||
    statement.argument === null ||
    rest.length > 0
  ) {
    return body;
  }

  return statement.argument;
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
      const body = wholeBody(node);

      if (
        unwrapExpression(body).type !== "ConditionalExpression" ||
        !inScope(context)
      ) {
        return;
      }

      context.report({
        fix: (fixer) => {
          const fix = ternaryBodyFix(node, body, context.sourceCode);

          return fix === null
            ? null
            : fixer.replaceTextRange(fix.range, fix.text);
        },
        messageId: "ternaryBody",
        node: node.body,
      });
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow an arrow function whose whole body is a ternary. Write the body with braces, an `if` and early returns.",
    },
    fixable: "code",
    messages: {
      ternaryBody:
        "Write this arrow function with braces: replace the ternary with an `if` and early returns.",
    },
    schema: [codeScopeSchema],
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
    schema: [codeScopeSchema],
    type: "suggestion",
  },
});

const isJoin = (node: ESTree.Node): node is ESTree.LogicalExpression =>
  node.type === "LogicalExpression" && node.operator !== "??";

const joinsWith = (
  node: ESTree.Node,
  operator: ESTree.LogicalExpression["operator"]
): boolean => {
  const expression = unwrapExpression(node);

  return (
    isJoin(expression) &&
    (expression.operator === operator ||
      joinsWith(expression.left, operator) ||
      joinsWith(expression.right, operator))
  );
};

const enclosing = (node: ESTree.Node): ESTree.Node | null => {
  const { parent } = node;

  return parent !== null && unwrapExpression(parent) !== parent
    ? enclosing(parent)
    : parent;
};

const noMixedCondition = defineRule({
  create: (context) => ({
    LogicalExpression: (node: ESTree.LogicalExpression) => {
      const parent = enclosing(node);

      if (!isJoin(node) || (parent !== null && isJoin(parent))) {
        return;
      }

      if (
        operandCount(node) >= 4 &&
        joinsWith(node, "&&") &&
        joinsWith(node, "||") &&
        inScope(context)
      ) {
        context.report({ messageId: "mixedCondition", node });
      }
    },
  }),
  meta: {
    docs: {
      description:
        "Disallow a condition that mixes `&&` and `||` over four or more operands. Split it into early returns or separate guards.",
    },
    messages: {
      mixedCondition:
        "Split this condition: it mixes `&&` and `||` over four or more operands. Return early on each case, write one guard per reason, or name a part with a boolean constant.",
    },
    schema: [codeScopeSchema],
    type: "suggestion",
  },
});

const isInTernaryBranch = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (parent === null || parent.type === "BlockStatement") {
    return false;
  }

  if (parent.type === "ConditionalExpression" && parent.test !== node) {
    return true;
  }

  return isInTernaryBranch(parent);
};

const isAbsent = (node: ESTree.Node) =>
  (node.type === "Identifier" && node.name === "undefined") ||
  (node.type === "Literal" && node.raw === "null");

const noNestedTernary = defineRule({
  create: (context) => {
    const absentText = (node: ESTree.Node) => {
      const expression = unwrapExpression(node);

      return isAbsent(expression)
        ? context.sourceCode.getText(expression)
        : null;
    };

    const fallsBackTo = (branch: ESTree.Node, other: ESTree.Node) => {
      const expression = unwrapExpression(branch);

      return (
        expression.type === "LogicalExpression" &&
        expression.operator === "??" &&
        absentText(other) !== null &&
        absentText(expression.right) === absentText(other)
      );
    };

    return {
      ConditionalExpression: (node: ESTree.ConditionalExpression) => {
        if (isInTernaryBranch(node) && inScope(context)) {
          context.report({ messageId: "nestedTernary", node });
        }

        const { alternate, consequent } = node;

        if (
          (fallsBackTo(consequent, alternate) ||
            fallsBackTo(alternate, consequent)) &&
          inScope(context)
        ) {
          context.report({ messageId: "repeatedFallback", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Disallow a ternary nested in a branch of another ternary, at any depth of the expression, and a ternary whose `??` falls back to the value of the other branch.",
    },
    messages: {
      nestedTernary:
        "Take this ternary out of the enclosing one: return early, or bind the inner choice to a constant first.",
      repeatedFallback:
        "This ternary and its `??` fall back to the same value: choose the source first, then apply `??` once, or return early.",
    },
    schema: [codeScopeSchema],
    type: "suggestion",
  },
});

export default definePlugin({
  meta: { name: "control-flow-policy" },
  rules: {
    "no-logical-arrow-body": noLogicalArrowBody,
    "no-mixed-condition": noMixedCondition,
    "no-nested-ternary": noNestedTernary,
    "no-ternary-arrow-body": noTernaryArrowBody,
    "prefer-early-return": preferEarlyReturn,
  },
});
