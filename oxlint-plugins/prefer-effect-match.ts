import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

import { codeScopeOf, codeScopeSchema, isInCodeScope } from "./code-scope.ts";
import { isObject } from "./predicates.ts";

const equalityOperators = ["==", "===", "!=", "!=="];

const isLiteral = (node: ESTree.Node): boolean =>
  node.type === "Literal" ||
  (node.type === "TemplateLiteral" && node.expressions.length === 0);

const taggedValue = (node: ESTree.CallExpression) => {
  const { callee } = node;

  if (
    callee.type !== "MemberExpression" ||
    callee.computed ||
    callee.object.type !== "Identifier" ||
    callee.property.type !== "Identifier"
  ) {
    return undefined;
  }

  const [value] = node.arguments;
  const { name } = callee.property;
  const isTagCheck =
    (name === "isTagged" && node.arguments.length === 2) ||
    (name === "is" &&
      node.arguments.length === 1 &&
      /^[A-Z]/u.test(callee.object.name));

  return isTagCheck ? value : undefined;
};

const siblingOf = (
  node: ESTree.IfStatement,
  offset: -1 | 1
): ESTree.Node | undefined => {
  const { parent } = node;

  if (parent?.type !== "BlockStatement" && parent?.type !== "Program") {
    return undefined;
  }

  const statements: readonly ESTree.Node[] = parent.body;

  return statements[statements.indexOf(node) + offset];
};

const lastBranch = (node: ESTree.IfStatement): ESTree.IfStatement => {
  if (node.alternate?.type === "IfStatement") {
    return lastBranch(node.alternate);
  }

  return node;
};

const previousCheck = (node: ESTree.IfStatement) => {
  if (node.parent?.type === "IfStatement" && node.parent.alternate === node) {
    return node.parent;
  }

  const before = siblingOf(node, -1);

  return before?.type === "IfStatement" ? lastBranch(before) : undefined;
};

export const preferEffectMatchRule = defineRule({
  create: (context) => {
    const [option] = context.options;
    const tagChains = codeScopeOf(
      isObject(option) && "tagChains" in option ? option.tagChains : undefined
    );
    const checksTagChains =
      tagChains !== undefined && isInCodeScope(context, tagChains);

    const comparedValue = (node: ESTree.Expression): string | undefined => {
      if (
        node.type !== "BinaryExpression" ||
        !equalityOperators.includes(node.operator)
      ) {
        return undefined;
      }
      if (isLiteral(node.left)) {
        return context.sourceCode.getText(node.right);
      }
      if (isLiteral(node.right)) {
        return context.sourceCode.getText(node.left);
      }
      return undefined;
    };

    const taggedValues = (test: ESTree.Expression): readonly string[] => {
      if (test.type === "ParenthesizedExpression") {
        return taggedValues(test.expression);
      }
      if (test.type === "LogicalExpression") {
        return [...taggedValues(test.left), ...taggedValues(test.right)];
      }
      const value =
        test.type === "CallExpression" ? taggedValue(test) : undefined;

      return value === undefined ? [] : [context.sourceCode.getText(value)];
    };

    const sharesTaggedValue = (
      node: ESTree.IfStatement,
      other: ESTree.Node | null | undefined
    ) => {
      if (other?.type !== "IfStatement") {
        return false;
      }
      const values = taggedValues(other.test);

      return taggedValues(node.test).some((value) => values.includes(value));
    };

    return {
      ConditionalExpression: (node: ESTree.ConditionalExpression) => {
        if (node.parent?.type === "ConditionalExpression") {
          return;
        }
        const value = comparedValue(node.test);
        if (value === undefined) {
          return;
        }

        let alternate = node.alternate;
        let literalChecks = 1;
        while (alternate.type === "ConditionalExpression") {
          if (comparedValue(alternate.test) !== value) {
            return;
          }
          literalChecks += 1;
          alternate = alternate.alternate;
        }

        if (literalChecks > 1) {
          context.report({ messageId: "preferMatch", node });
        }
      },
      IfStatement: (node: ESTree.IfStatement) => {
        if (!checksTagChains) {
          return;
        }

        if (sharesTaggedValue(node, previousCheck(node))) {
          return;
        }

        if (sharesTaggedValue(node, node.alternate ?? siblingOf(node, 1))) {
          context.report({ messageId: "preferTagMatch", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Use Match from Effect for chained literal ternaries and for chained tag checks over the same value.",
    },
    messages: {
      preferMatch:
        "Use Match from Effect instead of a chained literal ternary.",
      preferTagMatch:
        "Use Match.value with Match.tag from Effect, or Effect.catchTag for an error, instead of a chain of tag checks over the same value.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: { tagChains: codeScopeSchema },
        type: "object",
      },
    ],
    type: "problem",
  },
});
