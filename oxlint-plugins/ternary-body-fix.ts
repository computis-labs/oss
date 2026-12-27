import type { Context, ESTree } from "@oxlint/plugins";

type SourceCode = Context["sourceCode"];

type Comment = ReturnType<SourceCode["getAllComments"]>[number];

type Wrapper =
  | ESTree.TSAsExpression
  | ESTree.TSNonNullExpression
  | ESTree.TSSatisfiesExpression;

interface Leaf {
  readonly node: ESTree.Node;
  readonly type: "leaf";
  readonly wrappers: readonly Wrapper[];
}

interface Choice {
  readonly alternate: Outcome;
  readonly consequent: Outcome;
  readonly test: ESTree.Node;
  readonly type: "choice";
}

type Outcome = Choice | Leaf;

const isWrapper = (node: ESTree.Node): node is Wrapper =>
  node.type === "TSAsExpression" ||
  node.type === "TSNonNullExpression" ||
  node.type === "TSSatisfiesExpression";

const withoutParentheses = (node: ESTree.Node): ESTree.Node => {
  if (node.type === "ParenthesizedExpression") {
    return withoutParentheses(node.expression);
  }

  return node;
};

const wrapsTernary = (node: ESTree.Node): boolean => {
  const expression = withoutParentheses(node);

  if (isWrapper(expression)) {
    return wrapsTernary(expression.expression);
  }

  return expression.type === "ConditionalExpression";
};

const outcomeOf = (
  node: ESTree.Node,
  wrappers: readonly Wrapper[]
): Outcome => {
  const expression = withoutParentheses(node);

  if (isWrapper(expression) && wrapsTernary(expression.expression)) {
    return outcomeOf(expression.expression, [expression, ...wrappers]);
  }

  if (expression.type !== "ConditionalExpression") {
    return { node: expression, type: "leaf", wrappers };
  }

  return {
    alternate: outcomeOf(expression.alternate, wrappers),
    consequent: outcomeOf(expression.consequent, wrappers),
    test: withoutParentheses(expression.test),
    type: "choice",
  };
};

const leavesOf = (outcome: Outcome): readonly Leaf[] => {
  if (outcome.type === "leaf") {
    return [outcome];
  }

  return [...leavesOf(outcome.consequent), ...leavesOf(outcome.alternate)];
};

const keptNodes = (outcome: Outcome): readonly ESTree.Node[] => {
  if (outcome.type === "leaf") {
    return [outcome.node];
  }

  return [
    outcome.test,
    ...keptNodes(outcome.consequent),
    ...keptNodes(outcome.alternate),
  ];
};

const isConstWrapper = (wrapper: Wrapper) =>
  wrapper.type === "TSAsExpression" &&
  wrapper.typeAnnotation.type === "TSTypeReference" &&
  wrapper.typeAnnotation.typeName.type === "Identifier" &&
  wrapper.typeAnnotation.typeName.name === "const";

const allowsConst = ({ type }: ESTree.Node) =>
  type === "ArrayExpression" ||
  type === "Literal" ||
  type === "ObjectExpression" ||
  type === "TemplateLiteral";

const isBoolean = (node: ESTree.Node): boolean => {
  const expression = withoutParentheses(node);

  if (expression.type === "Literal") {
    return typeof expression.value === "boolean";
  }

  if (expression.type === "UnaryExpression") {
    return expression.operator === "!";
  }

  if (expression.type === "LogicalExpression") {
    return (
      expression.operator !== "??" &&
      isBoolean(expression.left) &&
      isBoolean(expression.right)
    );
  }

  return (
    expression.type === "BinaryExpression" &&
    /^(?:[!=]==?|[<>]=?|in|instanceof)$/u.test(expression.operator)
  );
};

const mayInferPredicate = (
  arrow: ESTree.ArrowFunctionExpression,
  leaves: readonly Leaf[]
) =>
  (arrow.returnType === null || arrow.returnType === undefined) &&
  arrow.params.length > 0 &&
  leaves.every(({ node }) => isBoolean(node)) &&
  leaves.some(({ node }) => node.type !== "Literal");

const bodyRange = (
  arrow: ESTree.ArrowFunctionExpression,
  sourceCode: SourceCode
): readonly [number, number] | null => {
  if (arrow.body.type === "BlockStatement") {
    return [arrow.body.start + 1, arrow.body.end - 1];
  }

  const token = sourceCode.getTokenBefore(
    arrow.body,
    ({ value }) => value === "=>"
  );

  return token === null ? null : [token.end, arrow.end];
};

const placeComments = (
  comments: readonly Comment[],
  kept: readonly ESTree.Node[],
  text: string
): ReadonlyMap<ESTree.Node, readonly Comment[]> | null => {
  const placed = new Map<ESTree.Node, readonly Comment[]>();

  for (const comment of comments) {
    if (
      kept.some(
        (node) => node.start <= comment.start && comment.end <= node.end
      )
    ) {
      continue;
    }

    const previous = kept.findLast((node) => node.end <= comment.start);
    const next = kept.find((node) => comment.end <= node.start);

    const trails =
      previous !== undefined &&
      !text.slice(previous.end, comment.start).includes("\n") &&
      /^[ \t]*(?:\r?\n|$)/u.test(text.slice(comment.end));

    const owner = trails ? previous : next;

    if (
      owner === undefined ||
      /(?:eslint|oxlint)-disable-line/u.test(comment.value)
    ) {
      return null;
    }

    placed.set(owner, [...(placed.get(owner) ?? []), comment]);
  }

  return placed;
};

export const ternaryBodyFix = (
  arrow: ESTree.ArrowFunctionExpression,
  ternary: ESTree.Node,
  sourceCode: SourceCode
): { readonly range: [number, number]; readonly text: string } | null => {
  const range = bodyRange(arrow, sourceCode);
  const outcome = outcomeOf(ternary, []);
  const leaves = leavesOf(outcome);

  if (range === null || mayInferPredicate(arrow, leaves)) {
    return null;
  }

  if (
    leaves.some(
      ({ node, wrappers }) =>
        wrappers.some(isConstWrapper) && !allowsConst(node)
    )
  ) {
    return null;
  }

  const [start, end] = range;
  const comments = sourceCode
    .getAllComments()
    .filter((comment) => start <= comment.start && comment.end <= end);

  const placed = placeComments(comments, keptNodes(outcome), sourceCode.text);

  if (placed === null) {
    return null;
  }

  const withComments = (node: ESTree.Node, statement: string) =>
    [
      ...(placed.get(node) ?? []).map((comment) => sourceCode.getText(comment)),
      statement,
    ].join("\n");

  const print = (current: Outcome): string => {
    if (current.type === "choice") {
      const guard = `if (${sourceCode.getText(current.test)}) {\n${print(current.consequent)}\n}`;

      return `${withComments(current.test, guard)}\n\n${print(current.alternate)}`;
    }

    const { node, wrappers } = current;
    const value = sourceCode.getText(node);

    const wrapped = wrappers.reduce(
      (inner, wrapper) =>
        `(${inner})${sourceCode.text.slice(wrapper.expression.end, wrapper.end).replace(/^[\s)]*/u, " ")}`,
      node.type === "SequenceExpression" ? `(${value})` : value
    );

    return withComments(node, `return ${wrapped};`);
  };

  const block = `\n${print(outcome)}\n`;

  return {
    range: [start, end],
    text: arrow.body.type === "BlockStatement" ? block : ` {${block}}`,
  };
};
