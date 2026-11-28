import ts from 'typescript';
import { globalName, propertyAccess, repositoryRoot, scanSource } from './source-scan.ts';

export const envReadsLabel = 'G4 env reads';

export function checkEnvReads(root = repositoryRoot): void {
  scanSource(root, '.', envReadsLabel, (node, path) => {
    if (path === 'src/server/api/config.ts') {
      return;
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const member = propertyAccess(node);
      if (member?.name === 'env' && globalName(member.owner) === 'process') {
        return 'cannot access process.env outside src/server/api/config.ts';
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name)
      && node.initializer && globalName(node.initializer) === 'process') {
      for (const element of node.name.elements) {
        const name = element.propertyName ?? element.name;
        if ((ts.isIdentifier(name) || ts.isStringLiteral(name)) && name.text === 'env') {
          return 'cannot access process.env outside src/server/api/config.ts';
        }
      }
    }
  });
}
