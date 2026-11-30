import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { repositoryRoot } from './source-scan.ts';

export const nameResolutionLabel = 'G5 name resolution';

/** Find reads of name packs and resolved display entries outside the domain's resolver. */
export function checkNameResolution(root = repositoryRoot): string {
  const directory = resolve(root, 'src/domain');
  const files = ts.sys.readDirectory(directory, ['.ts', '.mts', '.cts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
  const program = ts.createProgram(files, {
    module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ESNext, allowJs: true, strict: true, types: [],
  });
  const checker = program.getTypeChecker();
  function isNamingData(type: ts.Type): boolean {
    if (type.isUnion()) return type.types.some(isNamingData);
    if (type.getProperty('display') && type.getProperty('short')) return true;
    const schools = type.getProperty('schools');
    if (!schools || !type.getProperty('conferences')) return false;
    const entry = checker.getTypeOfSymbol(schools).getStringIndexType();
    return entry?.getProperty('display') !== undefined;
  }
  for (const file of files.sort()) {
    const source = program.getSourceFile(file);
    if (!source) throw new Error(nameResolutionLabel + ': cannot read ' + file);
    const path = relative(root, file).split(sep).join('/');
    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node)) return;
      if (path === 'src/domain/names.ts' && ts.isFunctionDeclaration(node)
        && node.name?.text === 'resolveName' && ts.isSourceFile(node.parent)) return;

      // Checking both the receiver and the result covers aliased maps, bracket
      // access and calls to resolveName through a renamed import.
      let readsName = false;
      if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        readsName = isNamingData(checker.getTypeAtLocation(node.expression)) || isNamingData(checker.getTypeAtLocation(node));
      } else if (ts.isCallExpression(node) || ts.isObjectBindingPattern(node)) {
        readsName = isNamingData(checker.getTypeAtLocation(node));
      }
      if (readsName) {
        const { line, character } = source!.getLineAndCharacterOfPosition(node.getStart(source));
        throw new Error(`${nameResolutionLabel}: ${path}:${line + 1}:${character + 1} name-pack lookup outside resolveName`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return '1 guard';
}
