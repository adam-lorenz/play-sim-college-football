import ts from 'typescript';
import { globalName, propertyAccess, repositoryRoot, scanSource } from './source-scan.ts';

export const bannedApisLabel = 'G2 banned APIs';

const bannedMethods = new Set([
  'Math.random',
  'Date.now',
  'performance.now',
  'crypto.randomUUID',
]);
const bannedTimers = new Set(['setTimeout', 'setInterval']);

export function checkBannedApis(root = repositoryRoot): void {
  scanSource(root, 'src/domain', bannedApisLabel, (node) => {
    if (ts.isNewExpression(node) && globalName(node.expression) === 'Date') {
      return 'cannot use new Date';
    }
    if (ts.isCallExpression(node)) {
      const direct = globalName(node.expression);
      if (direct && bannedTimers.has(direct)) {
        return 'cannot use ' + direct;
      }
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const member = propertyAccess(node);
      if (member) {
        const name = globalName(member.owner) + '.' + member.name;
        if (bannedMethods.has(name)) {
          return 'cannot use ' + name;
        }
      }
    }
  });
}
