import type { ESTree, SourceCode } from "@oxlint/plugins";

export type FunctionNode =
  | ESTree.ArrowFunctionExpression
  | ESTree.Function
  | ESTree.TSCallSignatureDeclaration
  | ESTree.TSConstructSignatureDeclaration
  | ESTree.TSConstructorType
  | ESTree.TSFunctionType
  | ESTree.TSMethodSignature;

export interface AnnotatedParameter {
  readonly name: string;
  readonly type: ESTree.TSType;
}

export function functionVisitor(check: (node: FunctionNode) => void) {
  return {
    ArrowFunctionExpression: check,
    FunctionDeclaration: check,
    FunctionExpression: check,
    TSCallSignatureDeclaration: check,
    TSConstructSignatureDeclaration: check,
    TSConstructorType: check,
    TSDeclareFunction: check,
    TSEmptyBodyFunctionExpression: check,
    TSFunctionType: check,
    TSMethodSignature: check,
  };
}

function bindingOf(
  parameter: ESTree.ParamPattern,
): ESTree.BindingPattern | ESTree.FormalParameterRest {
  return parameter.type === "TSParameterProperty" ? parameter.parameter : parameter;
}

function targetOf(
  binding: ESTree.BindingPattern | ESTree.FormalParameterRest,
): ESTree.BindingPattern | ESTree.FormalParameterRest {
  return binding.type === "AssignmentPattern" ? targetOf(binding.left) : binding;
}

export function annotatedParameters(
  node: FunctionNode,
  sourceCode: SourceCode,
): AnnotatedParameter[] {
  const parameters: AnnotatedParameter[] = [];
  for (const parameter of node.params) {
    const target = targetOf(bindingOf(parameter));
    const type = target.typeAnnotation?.typeAnnotation;
    if (type === undefined) {
      continue;
    }
    const name = target.type === "Identifier" ? target.name : sourceCode.getText(target);
    parameters.push({ name, type });
  }
  return parameters;
}

function memberMatchesType(
  member: ESTree.TSTypeLiteral["members"][number],
  isKind: (inner: ESTree.TSType) => boolean,
): boolean {
  if (member.type === "TSPropertySignature" && member.typeAnnotation !== null) {
    return includesType(member.typeAnnotation.typeAnnotation, isKind);
  }
  if (member.type === "TSIndexSignature") {
    return includesType(member.typeAnnotation.typeAnnotation, isKind);
  }
  return false;
}

function tupleElementMatches(
  member: ESTree.TSTupleType["elementTypes"][number],
  isKind: (inner: ESTree.TSType) => boolean,
): boolean {
  if (member.type === "TSNamedTupleMember") {
    return tupleElementMatches(member.elementType, isKind);
  }
  if (member.type === "TSOptionalType" || member.type === "TSRestType") {
    return includesType(member.typeAnnotation, isKind);
  }
  return includesType(member, isKind);
}

export function includesType(
  type: ESTree.TSType,
  isKind: (member: ESTree.TSType) => boolean,
): boolean {
  if (isKind(type)) {
    return true;
  }
  if (type.type === "TSArrayType") {
    return includesType(type.elementType, isKind);
  }
  if (type.type === "TSTypeOperator") {
    return includesType(type.typeAnnotation, isKind);
  }
  if (type.type === "TSMappedType") {
    return type.typeAnnotation !== null && includesType(type.typeAnnotation, isKind);
  }
  if (type.type === "TSConditionalType") {
    return includesType(type.trueType, isKind) || includesType(type.falseType, isKind);
  }
  if (type.type === "TSUnionType" || type.type === "TSIntersectionType") {
    return type.types.some((member) => {
      return includesType(member, isKind);
    });
  }
  if (type.type === "TSTupleType") {
    return type.elementTypes.some((member) => {
      return tupleElementMatches(member, isKind);
    });
  }
  if (type.type === "TSTypeReference" && type.typeArguments !== null) {
    return type.typeArguments.params.some((param) => {
      return includesType(param, isKind);
    });
  }
  if (type.type === "TSTypeLiteral") {
    return type.members.some((member) => {
      return memberMatchesType(member, isKind);
    });
  }
  return false;
}

export function referenceName(type: ESTree.TSType): string | undefined {
  if (type.type !== "TSTypeReference" || type.typeName.type !== "Identifier") {
    return undefined;
  }
  return type.typeName.name;
}
