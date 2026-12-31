import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

import { annotatedParameters, functionVisitor, includesType, referenceName } from "../types.ts";

const GUARD_NAMES = new Set(["isRecord", "isObject", "isPlainObject"]);

function isUnknown(type: ESTree.TSType): boolean {
  return type.type === "TSUnknownKeyword";
}

function isLooseValueType(type: ESTree.TSType): boolean {
  if (type.type === "TSTypeLiteral") {
    return type.members.length === 0;
  }
  return (
    type.type === "TSUnknownKeyword" ||
    type.type === "TSAnyKeyword" ||
    type.type === "TSObjectKeyword"
  );
}

function isInTypeParameterConstraint(node: ESTree.Node): boolean {
  let child: ESTree.Node = node;
  for (
    let parent = node.parent;
    parent !== null && parent.type !== "Program";
    parent = parent.parent
  ) {
    if (parent.type === "TSTypeParameter" && parent.constraint === child) {
      return true;
    }
    child = parent;
  }
  return false;
}

function isRejectionCallback(node: ESTree.Node): boolean {
  const parent = node.parent;
  if (
    parent?.type !== "CallExpression" ||
    parent.callee.type !== "MemberExpression" ||
    parent.callee.computed ||
    parent.callee.property.type !== "Identifier"
  ) {
    return false;
  }
  const method = parent.callee.property.name;
  return (
    (method === "catch" && parent.arguments[0] === node) ||
    (method === "then" && parent.arguments[1] === node)
  );
}

function isLooseObjectType(type: ESTree.TSType): boolean {
  if (type.type === "TSObjectKeyword") {
    return true;
  }
  if (type.type === "TSTypeLiteral") {
    if (type.members.length === 0) {
      return true;
    }
    return type.members.every((member) => {
      return (
        member.type === "TSIndexSignature" &&
        includesType(member.typeAnnotation.typeAnnotation, isLooseValueType)
      );
    });
  }
  if (type.type === "TSTypeReference" && referenceName(type) === "Record") {
    const value = type.typeArguments?.params[1];
    return value !== undefined && includesType(value, isLooseValueType);
  }
  return false;
}

export const noUnknownParameters = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans unknown parameters except rejection callbacks named cause." },
    messages: {
      unknownParameter:
        "Parameter `{{parameter}}` accepts `unknown`. Type the value at the input boundary instead.",
    },
  },
  createOnce(context) {
    return functionVisitor((node) => {
      const rejection = isRejectionCallback(node);
      for (const { name, type } of annotatedParameters(node, context.sourceCode)) {
        if ((rejection && name === "cause") || !includesType(type, isUnknown)) {
          continue;
        }
        context.report({ node: type, messageId: "unknownParameter", data: { parameter: name } });
      }
    });
  },
});

export const noUnknownReturns = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans functions returning unknown or types containing unknown." },
    messages: {
      unknownReturn:
        "Do not return `unknown`. Type the value at its source and return that concrete type.",
    },
  },
  createOnce(context) {
    return functionVisitor((node) => {
      const type = node.returnType?.typeAnnotation;
      if (type !== undefined && includesType(type, isUnknown)) {
        context.report({ node: type, messageId: "unknownReturn" });
      }
    });
  },
});

export const noUnknownTypeAliases = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans unknown in type aliases, interfaces, class fields, and defaults." },
    messages: {
      unknownAlias:
        "Do not model values as `unknown`. Define the concrete domain or contract type instead.",
    },
  },
  createOnce(context) {
    const checkType = (type: ESTree.TSType | null | undefined) => {
      if (type !== null && type !== undefined && includesType(type, isUnknown)) {
        context.report({ node: type, messageId: "unknownAlias" });
      }
    };
    return {
      TSTypeAliasDeclaration(node) {
        checkType(node.typeAnnotation);
      },
      TSPropertySignature(node) {
        if (node.parent.type === "TSInterfaceBody") {
          checkType(node.typeAnnotation?.typeAnnotation);
        }
      },
      PropertyDefinition(node) {
        checkType(node.typeAnnotation?.typeAnnotation);
      },
      TSTypeParameter(node) {
        checkType(node.default);
      },
    };
  },
});

export const noUnsafeDictionaryType = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans dictionaries whose values are unknown, any, object or {}." },
    messages: {
      unsafeDictionary:
        "Avoid loose dictionary values (`unknown`, `any`, `object`, `{}`). Type the value domain explicitly.",
    },
  },
  createOnce(context) {
    const check = (node: ESTree.Node, value: ESTree.TSType | undefined) => {
      if (
        value !== undefined &&
        includesType(value, isLooseValueType) &&
        !isInTypeParameterConstraint(node)
      ) {
        context.report({ node, messageId: "unsafeDictionary" });
      }
    };
    return {
      TSTypeReference(node) {
        if (referenceName(node) === "Record") {
          check(node, node.typeArguments?.params[1]);
        }
      },
      TSIndexSignature(node) {
        check(node, node.typeAnnotation.typeAnnotation);
      },
    };
  },
});

export const noObjectParameters = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans the broad `object` type on function parameters." },
    messages: {
      objectParameter:
        "Parameter `{{parameter}}` accepts any `object`. Accept the concrete interface or type instead.",
    },
  },
  createOnce(context) {
    return functionVisitor((node) => {
      for (const { name, type } of annotatedParameters(node, context.sourceCode)) {
        if (
          includesType(type, (member) => {
            return member.type === "TSObjectKeyword";
          })
        ) {
          context.report({ node: type, messageId: "objectParameter", data: { parameter: name } });
        }
      }
    });
  },
});

export const noRecordGuard = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Bans runtime type guards that narrow values to arbitrary objects." },
    messages: {
      recordGuard:
        "Do not narrow untyped values to arbitrary objects. Parse them into a typed contract at the input boundary.",
    },
  },
  createOnce(context) {
    const isGuardFunction = (node: ESTree.Function | ESTree.ArrowFunctionExpression): boolean => {
      if (node.returnType?.typeAnnotation.type === "TSTypePredicate") {
        return true;
      }

      for (const { type } of annotatedParameters(node, context.sourceCode)) {
        if (includesType(type, isUnknown)) {
          return true;
        }
      }

      return false;
    };
    return {
      FunctionDeclaration(node) {
        if (node.id !== null && GUARD_NAMES.has(node.id.name) && isGuardFunction(node)) {
          context.report({ node: node.id, messageId: "recordGuard" });
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          GUARD_NAMES.has(node.id.name) &&
          (node.init?.type === "ArrowFunctionExpression" ||
            node.init?.type === "FunctionExpression") &&
          isGuardFunction(node.init)
        ) {
          context.report({ node: node.id, messageId: "recordGuard" });
        }
      },
      TSTypePredicate(node) {
        const type = node.typeAnnotation?.typeAnnotation;
        if (type !== undefined && includesType(type, isLooseObjectType)) {
          context.report({ node, messageId: "recordGuard" });
        }
      },
    };
  },
});
