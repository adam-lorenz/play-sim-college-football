import { isBuiltin } from 'node:module';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { globalName } from './source-scan.ts';
import { assertTestImports, infrastructurePackages, testFilePattern } from './import-policy.ts';

export const importBoundaryLabel = 'G1 import boundary';

const sourceExtensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

function isDomainBoundaryPath(path: string): boolean {
  return /^(?:src\/(?:server|ui)|data)(?:\/|$)/.test(path) || /\.json$/i.test(path);
}

function moduleSpecifier(node: ts.Node): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier;
  }
  if (ts.isExternalModuleReference(node)) {
    return node.expression;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return node.argument.literal;
  }
}

function runtimeModuleLoader(node: ts.CallExpression): 'import()' | 'require()' | undefined {
  if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return 'import()';
  }
  if (globalName(node.expression) === 'require') {
    return 'require()';
  }
}

export function checkImportBoundary(root = fileURLToPath(new URL('../../', import.meta.url))): string {
  const domain = resolve(root, 'src/domain');
  const config = ts.getParsedCommandLineOfConfigFile(resolve(root, 'tsconfig.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    },
  });
  if (!config) {
    throw new Error('Cannot load TypeScript configuration for G1');
  }

  const { options } = config;
  const displayPath = (file: string) => relative(root, file).split(sep).join('/');
  const cache = ts.createModuleResolutionCache(root, (path) =>
    ts.sys.useCaseSensitiveFileNames ? path : path.toLowerCase(), options);

  function forbidden(source: string, name: string): boolean {
    if (name.startsWith('node:') || isBuiltin(name)) {
      return !(testFilePattern.test(source) && assertTestImports.includes(name));
    }

    const packageName = name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/');
    if (infrastructurePackages.includes(packageName) || isDomainBoundaryPath(name)) {
      return true;
    }
    if ((name.startsWith('.') || name.startsWith('/'))
      && isDomainBoundaryPath(displayPath(resolve(dirname(source), name)))) {
      return true;
    }

    const resolved = ts.resolveModuleName(name, source, options, ts.sys, cache).resolvedModule;
    return resolved !== undefined && isDomainBoundaryPath(displayPath(resolved.resolvedFileName));
  }

  const violations: string[] = [];
  const files = ts.sys.readDirectory(domain, sourceExtensions, ['**/node_modules/**']).sort();
  for (const file of files) {
    const contents = ts.sys.readFile(file);
    if (contents === undefined) {
      throw new Error('G1 cannot read ' + displayPath(file));
    }
    const source = ts.createSourceFile(file, contents, ts.ScriptTarget.Latest, true);
    function report(node: ts.Node, message: string): void {
      const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
      violations.push(`${displayPath(file)}:${line + 1}:${character + 1} ${message}`);
    }
    function visit(node: ts.Node): void {
      let specifier = moduleSpecifier(node);
      if (ts.isCallExpression(node)) {
        const loader = runtimeModuleLoader(node);
        if (loader) {
          const argument = node.arguments[0];
          if (argument && ts.isStringLiteral(argument)) {
            specifier = argument;
          } else {
            report(node, loader + ' requires a string literal module specifier');
          }
        }
      }
      if (specifier && ts.isStringLiteralLike(specifier) && forbidden(file, specifier.text)) {
        report(specifier, 'cannot import ' + specifier.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  if (violations.length > 0) {
    throw new Error(importBoundaryLabel + ': ' + violations.join('; '));
  }
  return '1 guard';
}
