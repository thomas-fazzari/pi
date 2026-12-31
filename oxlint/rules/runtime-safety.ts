import { defineRule } from "@oxlint/plugins";
import type { ESTree, SourceCode } from "@oxlint/plugins";

import { propertyNameOf } from "../ast.ts";

type ReflectMethod = "apply" | "get";

const ITERATOR_SOURCES = new Set(["values", "keys", "entries"]);

function isUndefinedProbe(node: ESTree.UnaryExpression): boolean {
  const parent = node.parent;
  if (parent.type !== "BinaryExpression" || !["===", "!==", "==", "!="].includes(parent.operator)) {
    return false;
  }
  const other = parent.left === node ? parent.right : parent.left;
  return other.type === "Literal" && other.value === "undefined";
}

function isGlobalObjectIdentifier(
  sourceCode: SourceCode,
  expr: ESTree.Expression,
  globalName: string,
): boolean {
  if (expr.type === "Identifier") {
    return expr.name === globalName && sourceCode.isGlobalReference(expr);
  }
  if (
    expr.type === "MemberExpression" &&
    expr.object.type === "Identifier" &&
    expr.object.name === "globalThis" &&
    propertyNameOf(expr) === globalName
  ) {
    return sourceCode.isGlobalReference(expr.object);
  }
  return false;
}

function reflectBan(method: ReflectMethod, message: string) {
  return defineRule({
    meta: {
      type: "problem",
      docs: { description: `Bans \`Reflect.${method}\` including aliases and destructuring.` },
      messages: { reflectCall: message },
    },
    createOnce(context) {
      return {
        MemberExpression(node) {
          if (
            node.object.type !== "Super" &&
            propertyNameOf(node) === method &&
            isGlobalObjectIdentifier(context.sourceCode, node.object, "Reflect")
          ) {
            context.report({ node, messageId: "reflectCall" });
          }
        },
        VariableDeclarator(node) {
          if (
            node.init === null ||
            !isGlobalObjectIdentifier(context.sourceCode, node.init, "Reflect")
          ) {
            return;
          }
          if (node.id.type === "Identifier") {
            context.report({ node, messageId: "reflectCall" });
            return;
          }
          if (node.id.type === "ObjectPattern") {
            for (const prop of node.id.properties) {
              if (
                prop.type === "Property" &&
                ((prop.key.type === "Identifier" && prop.key.name === method) ||
                  (prop.key.type === "Literal" && prop.key.value === method))
              ) {
                context.report({ node: prop, messageId: "reflectCall" });
              }
            }
          }
        },
      };
    },
  });
}

function methodCall(
  node: ESTree.Expression,
): { name: string; receiver: ESTree.Expression } | undefined {
  if (node.type !== "CallExpression" || node.callee.type !== "MemberExpression") {
    return undefined;
  }
  if (node.callee.object.type === "Super") {
    return undefined;
  }
  const name = propertyNameOf(node.callee);
  return name === undefined ? undefined : { name, receiver: node.callee.object };
}

function isObjectConstructor(expr: ESTree.Expression): boolean {
  if (expr.type === "Identifier") {
    return expr.name === "Object";
  }
  return (
    expr.type === "MemberExpression" &&
    expr.object.type === "Identifier" &&
    expr.object.name === "globalThis" &&
    propertyNameOf(expr) === "Object"
  );
}

function isLazyIterator(node: ESTree.Expression): boolean {
  const call = methodCall(node);
  if (call === undefined) {
    return false;
  }
  if (ITERATOR_SOURCES.has(call.name)) {
    return !isObjectConstructor(call.receiver);
  }
  return (call.name === "filter" || call.name === "map") && isLazyIterator(call.receiver);
}

function unwrapExpression(node: ESTree.Expression): ESTree.Expression {
  let current = node;
  while (
    current.type === "TSAsExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSNonNullExpression"
  ) {
    current = current.expression;
  }
  return current;
}

function isEmptyObject(node: ESTree.Expression): boolean {
  const unwrapped = unwrapExpression(node);
  return unwrapped.type === "ObjectExpression" && unwrapped.properties.length === 0;
}

function isConditionalEmptySpread(node: ESTree.Expression): boolean {
  if (node.type === "ConditionalExpression") {
    return isEmptyObject(node.consequent) || isEmptyObject(node.alternate);
  }
  return (
    node.type === "LogicalExpression" &&
    node.operator === "&&" &&
    unwrapExpression(node.right).type === "ObjectExpression"
  );
}

function isTrivialReturnValue(node: ESTree.Expression | null): boolean {
  if (node === null) {
    return true;
  }
  if (node.type === "Identifier" && node.name === "undefined") {
    return true;
  }
  if (node.type === "UnaryExpression" && node.operator === "void") {
    return true;
  }
  return (
    node.type === "Literal" &&
    (node.value === null || node.value === false || node.value === "" || node.value === 0)
  );
}

function isSilentFallback(node: ESTree.Expression | null): boolean {
  if (node === null) {
    return true;
  }
  const unwrapped = unwrapExpression(node);
  return (
    isTrivialReturnValue(unwrapped) ||
    isEmptyObject(unwrapped) ||
    (unwrapped.type === "ArrayExpression" && unwrapped.elements.length === 0)
  );
}

function isNoopCallback(node: ESTree.Expression | ESTree.SpreadElement | undefined): boolean {
  if (
    node === undefined ||
    (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression")
  ) {
    return false;
  }
  if (node.body === null) {
    return false;
  }
  if (node.body.type === "BlockStatement") {
    if (node.body.body.length === 0) {
      return true;
    }
    const only = node.body.body[0];
    if (node.body.body.length === 1 && only?.type === "ReturnStatement") {
      return isTrivialReturnValue(only.argument);
    }
    return false;
  }
  return isTrivialReturnValue(node.body);
}

export const noRuntimeTypeof = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans runtime typeof guessing on values." },
    messages: {
      runtimeTypeof:
        "Avoid runtime `typeof` checks on values. Discriminate on typed union tags or compare with null.",
    },
  },
  createOnce(context) {
    return {
      UnaryExpression(node) {
        if (node.operator === "typeof" && !isUndefinedProbe(node)) {
          context.report({ node, messageId: "runtimeTypeof" });
        }
      },
    };
  },
});

export const noReflectGet = reflectBan(
  "get",
  "Do not bypass static property typing with `Reflect.get`. Read typed properties directly.",
);

export const noReflectApply = reflectBan(
  "apply",
  "Do not invoke functions dynamically with `Reflect.apply`. Call the typed function directly.",
);

export const noArrayFilterMap = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: "Bans adjacent array filter().map() chains." },
    messages: {
      filterMap:
        "Avoid chaining `.filter().map()` on arrays, which allocates twice. Use a `for...of` loop or lazy iterator helpers.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const outer = methodCall(node);
        if (outer?.name !== "map") {
          return;
        }
        const inner = methodCall(outer.receiver);
        if (inner?.name === "filter" && !isLazyIterator(inner.receiver)) {
          context.report({ node, messageId: "filterMap" });
        }
      },
    };
  },
});

export const noConditionalEmptyObjectSpread = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: "Bans conditional spreads against empty objects." },
    messages: {
      emptySpread:
        "Avoid spreading `cond ? { a } : {}` or `cond && { a }`. Build the object explicitly or use an explicit optional field.",
    },
  },
  createOnce(context) {
    return {
      SpreadElement(node) {
        if (node.parent.type !== "ObjectExpression") {
          return;
        }
        if (isConditionalEmptySpread(unwrapExpression(node.argument))) {
          context.report({ node, messageId: "emptySpread" });
        }
      },
    };
  },
});

export const noSilentCatch = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Bans swallowing failures with an empty or trivial rejection handler or catch fallback.",
    },
    messages: {
      silentCatch:
        "Do not swallow promise rejections in an empty or trivial `.catch(...)` or `.then(..., noop)`. Handle, surface, or report the failure.",
      silentFallback:
        "This `catch` turns a failure into an empty value the caller cannot tell from real data. Rethrow, or return a typed error.",
    },
  },
  createOnce(context) {
    const noopNames = new Set<string>();
    const isNoopArg = (arg: ESTree.Expression | ESTree.SpreadElement | undefined): boolean => {
      return isNoopCallback(arg) || (arg?.type === "Identifier" && noopNames.has(arg.name));
    };
    return {
      Program() {
        noopNames.clear();
      },
      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && node.init !== null && isNoopCallback(node.init)) {
          noopNames.add(node.id.name);
        }
      },
      CatchClause(node) {
        const [only, ...rest] = node.body.body;
        if (
          only?.type === "ReturnStatement" &&
          rest.length === 0 &&
          isSilentFallback(only.argument)
        ) {
          context.report({ node, messageId: "silentFallback" });
        }
      },
      CallExpression(node) {
        const call = methodCall(node);
        if (call?.name === "catch" && isNoopArg(node.arguments[0])) {
          context.report({ node, messageId: "silentCatch" });
          return;
        }
        if (call?.name === "then" && isNoopArg(node.arguments[1])) {
          context.report({ node, messageId: "silentCatch" });
        }
      },
    };
  },
});
