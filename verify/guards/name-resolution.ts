import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { repositoryRoot } from './source-scan.ts';

export const nameResolutionLabel = 'G6 name resolution';

/** Domain code passes world.names directly to resolveName. Aliases, membership tests,
 * wrappers and whole-world calls can be rejected conservatively. G1 blocks raw data imports.
 * G6 does not track resolved strings or provenance lost through any, untyped JS,
 * throw/catch or arguments. Replay invariance is independently tested on the fixture. */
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
  const missing = new Set(['NamePack', 'NameEntry', 'ConferenceName']);
  for (const node of types.statements) {
    if (ts.isInterfaceDeclaration(node) && missing.delete(node.name.text)) {
      declarations.add(node);
    }
  }

  if (missing.size) throw new Error(nameResolutionLabel + ': missing pack interface ' + [...missing].join(', '));
  const resolver = program.getSourceFile(resolve(directory, 'names.ts'))?.statements.find(
    (node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === 'resolveName',
  );
  if (!resolver) throw new Error(nameResolutionLabel + ': missing resolver declaration in src/domain/names.ts');
  function isResolver(node: ts.Node): boolean {
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    return symbol?.valueDeclaration === resolver;
  }

  function resolverCall(node: ts.Node): boolean {
    return ts.isCallExpression(node) && isResolver(node.expression);
  }

  // Collect assignment targets, including destructuring and for-of/in targets.
  // A mutable alias has resolver provenance only while its initializer is its only write.
  const reassigned = new Set<ts.Symbol>();
  function markTarget(target: ts.Node): void {
    if (ts.isIdentifier(target)) {
      const symbol = checker.getSymbolAtLocation(target);
      if (symbol) reassigned.add(symbol);
    } else if (ts.isShorthandPropertyAssignment(target)) {
      const symbol = checker.getShorthandAssignmentValueSymbol(target);
      if (symbol) reassigned.add(symbol);
    } else {
      ts.forEachChild(target, markTarget);
    }
  }
  function findWrites(node: ts.Node): void {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
      && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) markTarget(node.left);
    if (ts.isForOfStatement(node) || ts.isForInStatement(node)) markTarget(node.initializer);
    ts.forEachChild(node, findWrites);
  }

  function resolvedEntry(node: ts.Expression): boolean {
    if (resolverCall(node)) return true;
    if (!ts.isIdentifier(node)) return false;
    const symbol = checker.getSymbolAtLocation(node);
    if (!symbol || reassigned.has(symbol)) return false;
    const declaration = symbol.valueDeclaration;
    return !!declaration && ts.isVariableDeclaration(declaration) && !!declaration.initializer
      && resolverCall(declaration.initializer);
  }

  function directNaming(type: ts.Type): boolean {
    if (type.flags & ts.TypeFlags.Instantiable) {
      const constraint = checker.getBaseConstraintOfType(type);
      return !!constraint && constraint !== type && directNaming(constraint);
    }
    if (type.isUnionOrIntersection()) return type.types.some(directNaming);
    if (!(type.flags & ts.TypeFlags.Object)) return false;
    if (type.symbol?.declarations?.some((node) => declarations.has(node))) return true;
    // Mapped read-only views retain the original declarations on their properties.
    return type.getProperties().some((property) => property.declarations?.some((node) => declarations.has(node.parent)));
  }

  const containsCache = new Map<ts.Type, boolean>();
  function containsNaming(type: ts.Type): boolean {
    const cached = containsCache.get(type);
    if (cached !== undefined) return cached;
    const seen = new Set<ts.Type>();
    const pending = [type];
    while (pending.length) {
      const current = pending.pop()!;
      if (seen.has(current)) continue;
      seen.add(current);
      if (directNaming(current)) {
        containsCache.set(type, true);
        return true;
      }
      if (current.flags & ts.TypeFlags.Instantiable) {
        if (current.flags & ts.TypeFlags.IndexedAccess) pending.push((current as ts.IndexedAccessType).objectType);
        const constraint = checker.getBaseConstraintOfType(current);
        if (constraint) pending.push(constraint);
      } else if (current.isUnionOrIntersection()) pending.push(...current.types);
      else if (current.flags & ts.TypeFlags.Object) {
        if ((current as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) {
          pending.push(...checker.getTypeArguments(current as ts.TypeReference));
        }
        for (const index of checker.getIndexInfosOfType(current)) pending.push(index.type);
        for (const property of current.getProperties()) pending.push(checker.getTypeOfSymbol(property));
      }
    }
    for (const visited of seen) containsCache.set(visited, false);
    return false;
  }

  // Check the input supplied by the caller, even if the callback accepts unknown.
  // Inline callbacks without erasing annotations are inspected by the normal AST walk.
  function callbackHidesNames(argument: ts.Expression): boolean {
    if (isResolver(argument)) return false;
    const context = checker.getContextualType(argument);
    if (!context) return false;
    const inline = ts.isArrowFunction(argument) || ts.isFunctionExpression(argument);
    const alternatives = context.isUnion() ? context.types : [context];
    return alternatives.some(type => type.getCallSignatures().some(signature =>
      signature.parameters.some((parameter, index) => {
        if (!containsNaming(checker.getTypeOfSymbol(parameter))) return false;
        if (!inline) return true;
        const annotation = argument.parameters[index]?.type;
        return !!annotation && !containsNaming(checker.getTypeFromTypeNode(annotation));
      })));
  }

  const failures: string[] = [];
  for (const file of files.sort()) {
    const source = program.getSourceFile(file);
    if (!source) throw new Error(nameResolutionLabel + ': cannot read ' + file);
    const path = relative(root, file).split(sep).join('/');
    function visit(node: ts.Node): void {
      if (ts.isTypeNode(node)) return;
      if (node === resolver) return;
      const typeOf = (value: ts.Node) => checker.getTypeAtLocation(value);
      const contains = (value: ts.Node) => containsNaming(typeOf(value));
      const canonical = resolverCall(node);
      const context = ts.isExpression(node) ? checker.getContextualType(node) : undefined;
      let readsName = !!context && !canonical && !resolverCall(node.parent)
        && contains(node) && !containsNaming(context);
      if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        const resolverInput = ts.isCallExpression(node.parent) && resolverCall(node.parent) && node.parent.arguments[0] === node;
        readsName ||= !resolvedEntry(node.expression) && (directNaming(typeOf(node.expression))
          || (!resolverInput && directNaming(typeOf(node))));
      } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        readsName ||= !canonical && (directNaming(typeOf(node)) || !!node.arguments?.some(argument => contains(argument) || callbackHidesNames(argument)));
      } else if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)
        || ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) {
        readsName ||= contains(node.expression);
      } else if (ts.isObjectBindingPattern(node)) {
        const declaration = node.parent;
        const fromResolver = ts.isVariableDeclaration(declaration) && declaration.initializer && resolverCall(declaration.initializer);
        readsName ||= !fromResolver && contains(node);
      }
      if (readsName) {
        const { line, character } = source!.getLineAndCharacterOfPosition(node.getStart(source));
        failures.push(`${path}:${line + 1}:${character + 1} name-pack lookup outside resolveName`);
        return;
      }
      ts.forEachChild(node, visit);
    }
    findWrites(source);
    visit(source);
  }
  if (failures.length) throw new Error(nameResolutionLabel + ': ' + failures.join('; '));
  return '1 guard';
}
