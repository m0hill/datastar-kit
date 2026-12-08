import { defineRule, type ESTree } from "@oxlint/plugins";

type Statement = ESTree.Program["body"][number];

const specifierName = (name: ESTree.ModuleExportName): string =>
  name.type === "Literal" ? String(name.value) : name.name;

const patternNames = (pattern: ESTree.BindingPattern | ESTree.BindingRestElement): string[] => {
  switch (pattern.type) {
    case "Identifier":
      return [pattern.name];
    case "AssignmentPattern":
      return patternNames(pattern.left);
    case "RestElement":
      return patternNames(pattern.argument);
    case "ArrayPattern":
      return pattern.elements.flatMap((element) => (element === null ? [] : patternNames(element)));
    case "ObjectPattern":
      return pattern.properties.flatMap((property) =>
        patternNames(property.type === "RestElement" ? property : property.value),
      );
    default:
      return [];
  }
};

const declaredNames = (statement: Statement): string[] => {
  const declaration =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? statement.declaration
      : statement;
  if (declaration === null || declaration === undefined) return [];
  switch (declaration.type) {
    case "ImportDeclaration":
      return (declaration.specifiers ?? []).map((specifier) => specifier.local.name);
    case "VariableDeclaration":
      return declaration.declarations.flatMap((declarator) => patternNames(declarator.id));
    case "FunctionDeclaration":
    case "ClassDeclaration":
    case "TSTypeAliasDeclaration":
    case "TSInterfaceDeclaration":
    case "TSEnumDeclaration":
      return declaration.id === null ? [] : [declaration.id.name];
    case "TSModuleDeclaration":
      return declaration.id.type === "Identifier" ? [declaration.id.name] : [];
    default:
      return [];
  }
};

/**
 * Ban renaming imports and exports without a reason. A rename hides where a name comes from, and
 * agents copy it everywhere once it appears.
 */
export const noUnneededImportAliasRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow `import { a as b }` unless the module already binds `a` or imports another `a`, and disallow renamed exports.",
    },
    messages: {
      importAlias:
        "Import `{{name}}` under its own name. Rename an import only when this module already has a `{{name}}`; for a module's functions, prefer a namespace import such as `import * as reply`.",
      exportAlias:
        "Export `{{name}}` under its own name, or rename it where it is declared. If the public name must differ, disable this rule on the line and say why.",
    },
  },
  createOnce(context) {
    return {
      Program(program) {
        const bound = new Set(program.body.flatMap(declaredNames));
        const importedCounts = new Map<string, number>();
        for (const statement of program.body) {
          if (statement.type !== "ImportDeclaration") continue;
          for (const specifier of statement.specifiers ?? []) {
            if (specifier.type !== "ImportSpecifier") continue;
            const name = specifierName(specifier.imported);
            importedCounts.set(name, (importedCounts.get(name) ?? 0) + 1);
          }
        }

        for (const statement of program.body) {
          if (statement.type === "ImportDeclaration") {
            for (const specifier of statement.specifiers ?? []) {
              if (specifier.type !== "ImportSpecifier") continue;
              const name = specifierName(specifier.imported);
              if (name === specifier.local.name) continue;
              if (name === "default" || bound.has(name)) continue;
              if ((importedCounts.get(name) ?? 0) > 1) continue;
              context.report({ node: specifier, messageId: "importAlias", data: { name } });
            }
          }
          if (statement.type === "ExportNamedDeclaration") {
            for (const specifier of statement.specifiers) {
              const name = specifierName(specifier.local);
              if (name === specifierName(specifier.exported) || name === "default") continue;
              context.report({ node: specifier, messageId: "exportAlias", data: { name } });
            }
          }
        }
      },
    };
  },
});
