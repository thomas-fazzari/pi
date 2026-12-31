import type { ESTree } from "@oxlint/plugins";

export function propertyNameOf(member: ESTree.MemberExpression): string | undefined {
  if (!member.computed) {
    return member.property.type === "Identifier" ? member.property.name : undefined;
  }
  return member.property.type === "Literal" && typeof member.property.value === "string"
    ? member.property.value
    : undefined;
}
