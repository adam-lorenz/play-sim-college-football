import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

const extensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];
const excluded = ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/coverage/**'];

export function scanSource(
  root: string,
  directory: string,
  guard: string,
  examine: (node: ts.Node, path: string) => string | undefined,
): void {
  const violations: string[] = [];
  for (const file of ts.sys.readDirectory(resolve(root, directory), extensions, excluded).sort()) {
    const path = relative(root, file).split(sep).join('/');
    const contents = ts.sys.readFile(file);
    if (contents === undefined) {
      throw new Error(guard + ': cannot read ' + path);
    }
    const source = ts.createSourceFile(file, contents, ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node): void {
      const violation = examine(node, path);
      if (violation) {
        const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(`${path}:${line + 1}:${character + 1} ${violation}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  if (violations.length > 0) {
    throw new Error(guard + ': ' + violations.join('; '));
  }
}

export function propertyAccess(node: ts.Expression): { owner: ts.Expression; name: string } | undefined {
  if (ts.isPropertyAccessExpression(node)) {
    return { owner: node.expression, name: node.name.text };
  }
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return { owner: node.expression, name: node.argumentExpression.text };
  }
}

export function globalName(node: ts.Expression): string | undefined {
  const expression = unwrapExpression(node);
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }
  const property = propertyAccess(expression);
  if (property && ts.isIdentifier(property.owner) && property.owner.text === 'globalThis') {
    return property.name;
  }
}

export function unwrapExpression(node: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)
    || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node)
    || ts.isSatisfiesExpression(node)) {
    node = node.expression;
  }
  return node;
}