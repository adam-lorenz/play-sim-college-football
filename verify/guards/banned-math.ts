import ts from 'typescript';
import { globalName, propertyAccess, repositoryRoot, scanSource, unwrapExpression } from './source-scan.ts';

export const bannedMathLabel = 'G3 banned math';

const bannedMethods = new Set(['exp', 'sin', 'cos', 'tan']);

function isIntegerExponent(node: ts.Expression | undefined): boolean {
  if (node === undefined) {
    return false;
  }
  const expression = unwrapExpression(node);
  if (ts.isPrefixUnaryExpression(expression) && (
    expression.operator === ts.SyntaxKind.PlusToken || expression.operator === ts.SyntaxKind.MinusToken
  )) {
    return isIntegerExponent(expression.operand);
  }
  return ts.isNumericLiteral(expression) && Number.isInteger(Number(expression.text));
}

export function checkBannedMath(root = repositoryRoot): void {
  scanSource(root, 'src/domain', bannedMathLabel, (node, path) => {
    if (path === 'src/domain/det-math.ts') {
      return;
    }
    if (ts.isBinaryExpression(node) && (
      node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskToken
      || node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskEqualsToken
    )
      && !isIntegerExponent(node.right)) {
      return 'cannot use exponentiation without a literal integer exponent';
    }
    if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) {
      return;
    }
    const member = propertyAccess(node);
    if (!member || globalName(member.owner) !== 'Math') {
      return;
    }
    if (bannedMethods.has(member.name) || member.name.startsWith('log')) {
      return 'cannot use Math.' + member.name;
    }
    if (member.name === 'pow') {
      let target: ts.Expression = node;
      while (ts.isExpression(target.parent) && unwrapExpression(target.parent) === node) {
        target = target.parent;
      }
      const call = target.parent;
      if (!ts.isCallExpression(call) || call.expression !== target || !isIntegerExponent(call.arguments[1])) {
        return 'cannot use Math.pow without a literal integer exponent';
      }
    }
  });
}
