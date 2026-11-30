import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { repositoryRoot } from './source-scan.ts';

export const nameResolutionLabel = 'G6 name resolution';

/** Typed domain code only. Erased boundaries (as unknown as, any, untyped JS)
 * can conceal provenance. Inspect one enclosing object, not arbitrary graphs. */
export function checkNameResolution(root = repositoryRoot): string {
  const directory = resolve(root, 'src/domain');
  const files = ts.sys.readDirectory(directory, ['.ts', '.mts', '.cts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
  const program = ts.createProgram(files, {
    module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ESNext, allowJs: true, strict: true, types: [],
  });
  const checker = program.getTypeChecker();
  const declarations = new Set<ts.Node>();
  const types = program.getSourceFile(resolve(directory, 'packs/types.ts'));
  if (!types) throw new Error(nameResolutionLabel + ': cannot read pack declarations');
  for (const node of types.statements) {
    if (ts.isInterfaceDeclaration(node) && ['NamePack', 'NameEntry', 'ConferenceName'].includes(node.name.text)) {
      declarations.add(node);
    }
  }

  function isNamingData(type: ts.Type, depth = 0): boolean {
    if (type.isUnionOrIntersection()) return type.types.some((part) => isNamingData(part, depth));
    if (!(type.flags & ts.TypeFlags.Object)) return false;
    if (type.symbol?.declarations?.some((node) => declarations.has(node))) return true;
    // Mapped read-only views retain the source declarations on their properties.
    const properties = type.getProperties();
    if (properties.some((property) => property.declarations?.some((node) => declarations.has(node.parent)))) return true;
    if (depth === 0) return false;
    return checker.getIndexInfosOfType(type).some((info) => isNamingData(info.type, depth - 1))
      || properties.some((property) => isNamingData(checker.getTypeOfSymbol(property), depth - 1));
  }

  const failures: string[] = [];
  for (const file of files.sort()) {
    const source = program.getSourceFile(file);
    if (!source) throw new Error(nameResolutionLabel + ': cannot read ' + file);
    const path = relative(root, file).split(sep).join('/');
    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node)) return;
      if (path === 'src/domain/names.ts' && ts.isFunctionDeclaration(node)
        && node.name?.text === 'resolveName' && ts.isSourceFile(node.parent)) return;
      const typed = (value: ts.Node, depth = 0) => isNamingData(checker.getTypeAtLocation(value), depth);
      let readsName = false;
      if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        readsName = typed(node.expression) || typed(node);
      } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        readsName = typed(node) || !!node.arguments?.some((argument) => typed(argument, 1));
      } else if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)
        || ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) {
        readsName = typed(node.expression, 1);
      } else if (ts.isVariableDeclaration(node) && node.initializer) {
        // Check before an explicit structural annotation can erase the original type.
        readsName = typed(node.initializer, 1) && (!!node.type || !ts.isIdentifier(node.name));
      } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        readsName = typed(node.right, 1);
      } else if (ts.isObjectBindingPattern(node)) {
        readsName = typed(node);
      }
      if (readsName) {
        const { line, character } = source!.getLineAndCharacterOfPosition(node.getStart(source));
        failures.push(`${path}:${line + 1}:${character + 1} name-pack lookup outside resolveName`);
        return;
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  if (failures.length) throw new Error(nameResolutionLabel + ': ' + failures.join('; '));
  return '1 guard';
}
