import { definePlugin, defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

import { isString } from "./predicates.ts";

const isMemberCall = (
  node: ESTree.Expression,
  namespace: string,
  property: string
) =>
  node.type === "MemberExpression" &&
  !node.computed &&
  node.object.type === "Identifier" &&
  node.object.name === namespace &&
  node.property.type === "Identifier" &&
  node.property.name === property;

const isCodeKey = (key: ESTree.PropertyKey) => {
  if (key.type === "Identifier") {
    return key.name === "code";
  }

  return key.type === "Literal" && key.value === "code";
};

const isCodeField = (property: ESTree.ObjectExpression["properties"][number]) =>
  property.type === "Property" && !property.computed && isCodeKey(property.key);

const rejectionInfo = (superClass: ESTree.Expression | null) => {
  if (superClass === null || superClass.type !== "CallExpression") {
    return null;
  }

  const { callee } = superClass;

  if (
    callee.type !== "CallExpression" ||
    !isMemberCall(callee.callee, "Domain", "Rejection")
  ) {
    return null;
  }

  const [tag, options] = superClass.arguments;

  if (tag === undefined || tag.type !== "Literal" || !isString(tag.value)) {
    return null;
  }

  if (options === undefined || options.type !== "ObjectExpression") {
    return null;
  }

  const codeProperty = options.properties.find(isCodeField);

  return { codeProperty, tag: tag.value };
};

const taggedErrorTag = (superClass: ESTree.Expression | null) => {
  if (superClass === null || superClass.type !== "CallExpression") {
    return null;
  }

  const { callee } = superClass;
  const isDataFactory = isMemberCall(callee, "Data", "TaggedError");
  const isSchemaFactory =
    callee.type === "CallExpression" &&
    isMemberCall(callee.callee, "Schema", "TaggedError");

  if (!isDataFactory && !isSchemaFactory) {
    return null;
  }

  const [tag, fields] = superClass.arguments;
  if (
    isSchemaFactory &&
    fields?.type === "ObjectExpression" &&
    fields.properties.some(isCodeField)
  ) {
    return null;
  }

  if (tag === undefined || tag.type !== "Literal" || !isString(tag.value)) {
    return null;
  }

  return tag.value;
};

const expectedCode = (tag: string) => {
  const withoutSuffix =
    tag.length > "Error".length && tag.endsWith("Error")
      ? tag.slice(0, -"Error".length)
      : tag;

  return withoutSuffix
    .replaceAll(/(?<tail>[a-z0-9])(?<head>[A-Z])/gu, "$<tail>_$<head>")
    .replaceAll(/(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu, "$<acronym>_$<word>")
    .replaceAll(/[^A-Za-z0-9]+/gu, "_")
    .toUpperCase();
};

const codeMember = (body: ESTree.ClassBody) =>
  body.body.find(
    (member) =>
      (member.type === "PropertyDefinition" ||
        member.type === "AccessorProperty") &&
      !member.computed &&
      isCodeKey(member.key)
  );

const requireTaggedErrorCode = defineRule({
  create: (context) => {
    const checkClass = (node: ESTree.Class) => {
      const rejection = rejectionInfo(node.superClass);
      if (rejection !== null) {
        const code = expectedCode(rejection.tag);
        const prop = rejection.codeProperty;
        if (prop === undefined || prop.type !== "Property") {
          context.report({
            data: { code, tag: rejection.tag },
            messageId: "missingCode",
            node: node.id ?? node,
          });
          return;
        }

        const { value } = prop;
        if (value.type !== "Literal" || !isString(value.value)) {
          context.report({
            data: { code },
            messageId: "literalCodeRequired",
            node: prop,
          });
          return;
        }

        if (value.value !== code) {
          context.report({
            data: { actual: value.value, code, tag: rejection.tag },
            fix: (fixer) => fixer.replaceText(value, JSON.stringify(code)),
            messageId: "codeMismatch",
            node: value,
          });
        }
        return;
      }

      const tag = taggedErrorTag(node.superClass);
      if (tag === null) {
        return;
      }

      const code = expectedCode(tag);
      const member = codeMember(node.body);

      if (member === undefined) {
        context.report({
          data: { code, tag },
          fix: (fixer) =>
            fixer.insertTextAfterRange(
              [node.body.start, node.body.start + 1],
              `\n  readonly code = ${JSON.stringify(code)};\n`
            ),
          messageId: "missingCode",
          node: node.id ?? node,
        });
        return;
      }

      if (member.type !== "PropertyDefinition" || member.static) {
        context.report({
          data: { code },
          messageId: "instanceFieldRequired",
          node: member,
        });
        return;
      }

      const { value } = member;
      if (
        value === null ||
        value.type !== "Literal" ||
        !isString(value.value)
      ) {
        context.report({
          data: { code },
          messageId: "literalCodeRequired",
          node: member,
        });
        return;
      }

      if (value.value !== code) {
        context.report({
          data: { actual: value.value, code, tag },
          fix: (fixer) => fixer.replaceText(value, JSON.stringify(code)),
          messageId: "codeMismatch",
          node: value,
        });
      }
    };

    return { ClassDeclaration: checkClass, ClassExpression: checkClass };
  },
  meta: {
    docs: {
      description:
        "Require every Data.TaggedError, Schema.TaggedError, and Domain.Rejection class to carry a fixed SCREAMING_SNAKE_CASE code field derived from its tag, unless its schema already has a code field.",
    },
    fixable: "code",
    messages: {
      codeMismatch:
        "Error '{{tag}}' declares code '{{actual}}'. Use the code derived from the tag: readonly code = \"{{code}}\".",
      instanceFieldRequired:
        'Declare the error code as a readonly instance field: readonly code = "{{code}}". A static or accessor member does not travel with the error value.',
      literalCodeRequired:
        'The error code must be a fixed string literal: readonly code = "{{code}}".',
      missingCode:
        "Error '{{tag}}' has no fixed code. Add readonly code = \"{{code}}\" to the class body, because a message or a cause alone does not identify the error.",
    },
    schema: [],
    type: "problem",
  },
});

export default definePlugin({
  meta: { name: "error-code-policy" },
  rules: { "require-tagged-error-code": requireTaggedErrorCode },
});
