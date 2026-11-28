import ts from 'typescript';
import { globalName, propertyAccess, repositoryRoot, scanSource } from './source-scan.ts';

export const bannedApisLabel = 'G2 banned APIs';

const bannedIdentifiers = new Set(['Date', 'crypto', 'performance']);
const bannedTimers = new Set(['setTimeout', 'setInterval']);

function isNamedMathAccess(node: ts.Expression): boolean {
  const parent = node.parent;
  return (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent))
    && propertyAccess(parent)?.owner === node;
}

export function checkBannedApis(root = repositoryRoot): void {
  scanSource(root, 'src/domain', bannedApisLabel, (node, path) => {
    if (ts.isIdentifier(node)) {
      if (bannedIdentifiers.has(node.text)) {
        return 'cannot use ' + node.text;
      }
      if (node.text === 'Math' && path !== 'src/domain/det-math.ts'
        && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node
          && globalName(node.parent) === 'Math')
        && !isNamedMathAccess(node)) {
        return 'cannot use Math as a value; use a direct, named Math property';
      }
    }
    if (ts.isCallExpression(node)) {
      const direct = globalName(node.expression);
      if (direct && bannedTimers.has(direct)) {
        return 'cannot use ' + direct;
      }
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const name = globalName(node);
      if (ts.isElementAccessExpression(node) && name && bannedIdentifiers.has(name)) {
        return 'cannot use ' + name;
      }
      if (name === 'Math' && path !== 'src/domain/det-math.ts' && !isNamedMathAccess(node)) {
        return 'cannot use Math as a value; use a direct, named Math property';
      }

      const member = propertyAccess(node);
      if (member?.name === 'random' && globalName(member.owner) === 'Math') {
        return 'cannot use Math.random';
      }
    }
  });
}
