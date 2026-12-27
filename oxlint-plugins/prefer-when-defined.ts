import { definePlugin, defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";
import { TypeFlags } from "typescript/unstable/sync";
import type { Type } from "typescript/unstable/sync";

import { codeScopeOf, codeScopeSchema, isInCodeScope } from "./code-scope.ts";
import { isObject, isString } from "./predicates.ts";
import { projectFor, typeAt } from "./type-information.ts";

const unwrap = (expression: ESTree.Expression): ESTree.Expression => {
  let current = expression;

  while (current.type === "ParenthesizedExpression") {
    current = current.expression;
  }

  return current;
};

const isNullish = (expression: ESTree.Expression | ESTree.PrivateIdentifier) =>
  (expression.type === "Identifier" && expression.name === "undefined") ||
  (expression.type === "Literal" && expression.value === null);

interface NullishCheck {
  readonly operator: ESTree.BinaryExpression["operator"];
  readonly tested: ESTree.Expression;
  readonly value: ESTree.Expression;
}

const nullishChecks = (
  test: ESTree.Expression,
  joiner: ESTree.LogicalExpression["operator"],
  operators: readonly ESTree.BinaryExpression["operator"][]
): readonly NullishCheck[] | undefined => {
  const expression = unwrap(test);

  if (
    expression.type === "LogicalExpression" &&
    expression.operator === joiner
  ) {
    const left = nullishChecks(expression.left, joiner, operators);
    const right = nullishChecks(expression.right, joiner, operators);

    return left === undefined || right === undefined
      ? undefined
      : [...left, ...right];
  }

  if (
    expression.type !== "BinaryExpression" ||
    expression.left.type === "PrivateIdentifier" ||
    !operators.includes(expression.operator)
  ) {
    return undefined;
  }

  const left = unwrap(expression.left);
  const right = unwrap(expression.right);

  if (isNullish(right)) {
    return [{ operator: expression.operator, tested: right, value: left }];
  }

  return isNullish(left)
    ? [{ operator: expression.operator, tested: left, value: right }]
    : undefined;
};

/**
 * The branches of a conditional that tests values against `undefined` or `null`: the
 * branch that runs when a value is missing, and the one that runs when they are all there.
 */
const nullishBranches = (node: ESTree.ConditionalExpression) => {
  const absent = nullishChecks(node.test, "||", ["===", "=="]);

  if (absent !== undefined) {
    return {
      checks: absent,
      defined: unwrap(node.alternate),
      missing: unwrap(node.consequent),
    };
  }

  const present = nullishChecks(node.test, "&&", ["!==", "!="]);

  return present === undefined
    ? undefined
    : {
        checks: present,
        defined: unwrap(node.consequent),
        missing: unwrap(node.alternate),
      };
};

const isNullLiteral = (node: ESTree.Expression) => node.type === "Literal";

const isLoose = ({ operator }: NullishCheck) =>
  operator === "==" || operator === "!=";

const admits = (type: Type, flag: TypeFlags): boolean =>
  type.flags === TypeFlags.Unknown ||
  type.isTypeParameter() ||
  (type.flags & flag) !== 0 ||
  (type.isUnionType() &&
    type.getTypes().some((member) => admits(member, flag)));

type Argument = ESTree.CallExpression["arguments"][number];

/**
 * True when the call of the defined branch passes the arguments of the other call and only
 * adds keys to its last one: `f()` against `f({ key })`, `f({ a })` against `f({ a, key })`,
 * or `f(query)` against `f({ ...query, key })`.
 */
const addsKeysOnly = (
  text: (node: ESTree.Node) => string,
  missing: readonly Argument[],
  defined: readonly Argument[]
) => {
  const last = defined.at(-1);

  if (
    last?.type !== "ObjectExpression" ||
    (defined.length !== missing.length && defined.length !== missing.length + 1)
  ) {
    return false;
  }

  const shared = defined.slice(0, -1);

  if (
    shared.some(
      (argument, index) =>
        missing[index] === undefined || text(argument) !== text(missing[index])
    )
  ) {
    return false;
  }

  const base = missing[defined.length - 1];

  if (base === undefined) {
    return true;
  }

  const keys = last.properties.map(text);

  if (base.type === "ObjectExpression") {
    const baseKeys = base.properties.map(text);
    return (
      keys.length > baseKeys.length &&
      baseKeys.every((key) => keys.includes(key))
    );
  }

  return last.properties.some(
    (property) =>
      property.type === "SpreadElement" &&
      text(property.argument) === text(base)
  );
};

const preferWhenDefined = defineRule({
  create: (context) => {
    const text = (node: ESTree.Node) => context.sourceCode.getText(node);
    const [option] = context.options;
    const helper =
      isObject(option) && "helper" in option && isString(option.helper)
        ? option.helper
        : "a whenDefined helper";
    const results = codeScopeOf(
      isObject(option) && "results" in option ? option.results : undefined
    );
    const checksResults =
      results !== undefined && isInCodeScope(context, results);

    const runsEffect = (node: ESTree.Node): boolean => {
      if (node.type === "YieldExpression") {
        return node.delegate;
      }

      if (
        node.type === "ArrowFunctionExpression" ||
        node.type === "FunctionExpression"
      ) {
        return false;
      }

      return (context.sourceCode.visitorKeys[node.type] ?? [])
        .flatMap((key) => Object.entries(node).filter(([name]) => name === key))
        .flatMap(([, child]) => {
          if (Array.isArray(child)) {
            return child;
          }

          return [child];
        })
        .some((child) => isObject(child) && runsEffect(child));
    };

    const treatsBothAsMissing = (checks: readonly NullishCheck[]) =>
      checks.every(({ value }) => {
        const own = checks.filter((check) => text(check.value) === text(value));

        if (own.some(isLoose)) {
          return true;
        }

        const testsNull = own.some(({ tested }) => isNullLiteral(tested));
        const testsUndefined = own.some(({ tested }) => !isNullLiteral(tested));

        if (testsNull && testsUndefined) {
          return true;
        }

        const type = typeAt(
          projectFor(context.physicalFilename),
          context.physicalFilename,
          own[0].value
        );

        return (
          type === undefined ||
          !admits(type, testsNull ? TypeFlags.Undefined : TypeFlags.Null)
        );
      });

    return {
      ConditionalExpression: (node: ESTree.ConditionalExpression) => {
        const branches = nullishBranches(node);

        if (branches === undefined) {
          return;
        }

        const { checks, defined, missing } = branches;

        if (
          checksResults &&
          isNullish(missing) &&
          !isNullish(defined) &&
          checks.every(({ value }) => text(value) !== text(defined)) &&
          treatsBothAsMissing(checks)
        ) {
          const name = isNullLiteral(missing) ? "whenNotNull" : "whenDefined";

          context.report({
            data: {
              missing: text(missing),
              name: runsEffect(defined) ? `${name}Effect` : name,
            },
            messageId: checks.length === 1 ? "result" : "nestedResult",
            node,
          });
          return;
        }

        if (checks.length > 1) {
          return;
        }

        if (
          missing.type === "ObjectExpression" &&
          missing.properties.length === 0 &&
          defined.type === "ObjectExpression" &&
          defined.properties.length > 0
        ) {
          context.report({ data: { helper }, messageId: "emptyObject", node });
          return;
        }

        if (
          missing.type === "CallExpression" &&
          defined.type === "CallExpression" &&
          text(missing.callee) === text(defined.callee) &&
          addsKeysOnly(text, missing.arguments, defined.arguments)
        ) {
          context.report({
            data: { helper },
            messageId: "duplicatedCall",
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Build an optional key or an optional result with whenDefined instead of a conditional that writes the object, the call or the missing value by hand.",
    },
    messages: {
      duplicatedCall:
        "Both branches make the same call and one only adds keys. Make the call once and spread the optional keys with {{helper}}.",
      nestedResult:
        "Do not return {{missing}} by hand when one of these values is missing. Nest one {{name}} per value.",
      result:
        "Do not return {{missing}} by hand when the value is missing. Use {{name}}.",
      emptyObject:
        "Spread the optional key with {{helper}} instead of choosing between {} and an object.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          helper: { type: "string" },
          results: codeScopeSchema,
        },
        type: "object",
      },
    ],
    type: "suggestion",
  },
});

const isCallOf = (identifier: ESTree.Node, methods: readonly string[]) => {
  const member = identifier.parent;

  return (
    member?.type === "MemberExpression" &&
    member.object === identifier &&
    !member.computed &&
    member.property.type === "Identifier" &&
    methods.includes(member.property.name) &&
    member.parent?.type === "CallExpression" &&
    member.parent.callee === member
  );
};

const isExported = (declarator: ESTree.VariableDeclarator) =>
  declarator.parent?.parent?.type === "ExportNamedDeclaration";

const noMembershipSet = defineRule({
  create: (context) => ({
    VariableDeclarator: (node: ESTree.VariableDeclarator) => {
      const init = node.init === null ? undefined : unwrap(node.init);

      if (
        node.id.type !== "Identifier" ||
        node.parent?.type !== "VariableDeclaration" ||
        node.parent.kind !== "const" ||
        init?.type !== "NewExpression" ||
        init.callee.type !== "Identifier" ||
        !context.sourceCode.isGlobalReference(init.callee) ||
        isExported(node)
      ) {
        return;
      }

      const reads = context.sourceCode
        .getDeclaredVariables(node)
        .flatMap((variable) => variable.references)
        .filter((reference) => !reference.init);

      if (reads.length === 0) {
        return;
      }

      if (
        init.callee.name === "Set" &&
        reads.every((reference) => isCallOf(reference.identifier, ["has"]))
      ) {
        context.report({ messageId: "set", node });
        return;
      }

      const [source] = init.arguments;

      if (
        init.callee.name === "Map" &&
        source?.type === "CallExpression" &&
        source.callee.type === "MemberExpression" &&
        source.callee.property.type === "Identifier" &&
        source.callee.property.name === "map" &&
        reads.length === 1 &&
        isCallOf(reads[0].identifier, ["get", "has"])
      ) {
        context.report({ messageId: "map", node });
      }
    },
  }),
  meta: {
    docs: {
      description:
        "Check membership on the array you already have instead of building a Set or a Map for one lookup.",
    },
    messages: {
      map: "This Map is read with one .get or .has. Look the row up with .find or .some on the source array.",
      set: "This Set is only used for .has. Check membership with .includes on the source array.",
    },
    schema: [],
    type: "suggestion",
  },
});

export default definePlugin({
  meta: { name: "object-policy" },
  rules: {
    "no-membership-set": noMembershipSet,
    "prefer-when-defined": preferWhenDefined,
  },
});
