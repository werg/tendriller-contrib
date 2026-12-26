#!/usr/bin/env node
// Zero-dependency TypeScript Compiler API type-aware linter for tendriller-contrib.
// Loads types/tsconfig.node.json and types/tsconfig.browser.json (with upstream
// @tendriller/* and @chronolog/* path mappings when --tendriller DIR is passed) and enforces:
//   - no-floating-promises (exempting node:test test/describe/it/before/after/beforeEach/afterEach and .skip/.only/.todo)
//   - await-thenable
//   - no-base-to-string (allowing RegExp, URL, Error, Date)
//   - no-explicit-any
//   - no-suppression (ts-ignore / ts-nocheck directives)
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';
import { PROJECTS, compilerHost, exportPaths, resolveSharedPackage } from './typecheck.ts';

export type LintRule =
  | 'no-floating-promises'
  | 'await-thenable'
  | 'no-base-to-string'
  | 'no-explicit-any'
  | 'no-suppression';

export interface LintViolation {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly rule: LintRule;
  readonly message: string;
}

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const SUPPRESSION_RE = /@ts-(?:ignore|nocheck)\b/u;

const NODE_TEST_CALLEES: ReadonlySet<string> = new Set([
  'test',
  'describe',
  'it',
  'before',
  'after',
  'beforeEach',
  'afterEach',
]);

const NODE_TEST_MODIFIERS: ReadonlySet<string> = new Set([
  'skip',
  'only',
  'todo',
]);

const SAFE_BUILTIN_NAMES: ReadonlySet<string> = new Set([
  'RegExp',
  'URL',
  'URLSearchParams',
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'ReferenceError',
  'URIError',
  'EvalError',
  'AggregateError',
  'DOMException',
  'Date',
  'String',
  'Number',
  'Boolean',
  'BigInt',
  'Symbol',
]);

const ASSIGNMENT_OPS: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

const LOGICAL_OPS: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function toPosix(filePath: string): string {
  return sep === '/' ? filePath : filePath.split(sep).join('/');
}

function isRepoSourceFile(sourceFile: ts.SourceFile, rootDir: string): boolean {
  if (sourceFile.isDeclarationFile) return false;
  const rel = toPosix(relative(rootDir, sourceFile.fileName));
  if (rel.startsWith('..') || rel.startsWith('node_modules/') || rel.includes('/node_modules/')) return false;
  return true;
}

function isObjectPrototypeDeclaration(decl: ts.Declaration): boolean {
  if (!ts.isMethodSignature(decl) && !ts.isPropertySignature(decl) && !ts.isMethodDeclaration(decl)) return false;
  const parent = decl.parent;
  return ts.isInterfaceDeclaration(parent) && parent.name.text === 'Object';
}

function isCallableType(type: ts.Type): boolean {
  if (type.getCallSignatures().length > 0) return true;
  if (type.isUnion()) return type.types.some(isCallableType);
  if (type.isIntersection()) return type.types.some(isCallableType);
  return false;
}

function isSingleThenableType(checker: ts.TypeChecker, type: ts.Type, node: ts.Node): boolean {
  if ((type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never | ts.TypeFlags.Void)) !== 0) {
    return false;
  }
  const sym = type.getSymbol();
  if (sym && (sym.name === 'Promise' || sym.name === 'PromiseLike')) return true;
  const thenProp = type.getProperty('then');
  if (!thenProp) return false;
  const thenType = checker.getTypeOfSymbolAtLocation(thenProp, node);
  return isCallableType(thenType);
}

function isPromiseLikeType(
  checker: ts.TypeChecker,
  type: ts.Type,
  node: ts.Node,
  seen: Set<ts.Type>,
): boolean {
  if (seen.has(type)) return false;
  seen.add(type);
  if ((type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never)) !== 0) return false;
  if (type.isUnion()) return type.types.some(t => isPromiseLikeType(checker, t, node, seen));
  if (type.isIntersection()) return type.types.some(t => isPromiseLikeType(checker, t, node, seen));
  return isSingleThenableType(checker, type, node);
}

function isPotentiallyThenableForAwait(
  checker: ts.TypeChecker,
  type: ts.Type,
  node: ts.Node,
  seen: Set<ts.Type>,
): boolean {
  if (seen.has(type)) return true;
  seen.add(type);
  if ((type.flags & (
    ts.TypeFlags.Any
    | ts.TypeFlags.Unknown
    | ts.TypeFlags.Never
    | ts.TypeFlags.TypeParameter
    | ts.TypeFlags.IndexedAccess
    | ts.TypeFlags.Conditional
    | ts.TypeFlags.Substitution
  )) !== 0) {
    return true;
  }
  if (type.isUnion()) return type.types.some(t => isPotentiallyThenableForAwait(checker, t, node, seen));
  if (type.isIntersection()) return type.types.some(t => isPotentiallyThenableForAwait(checker, t, node, seen));
  return isSingleThenableType(checker, type, node);
}

function hasSafeBuiltinName(type: ts.Type, seen: Set<ts.Type>): boolean {
  if (seen.has(type)) return false;
  seen.add(type);
  const symName = type.getSymbol()?.name;
  if (symName && SAFE_BUILTIN_NAMES.has(symName)) return true;
  const bases = type.getBaseTypes();
  if (bases) {
    for (const base of bases) {
      if (hasSafeBuiltinName(base, seen)) return true;
    }
  }
  return false;
}

function isSafeToStringSingleType(checker: ts.TypeChecker, type: ts.Type): boolean {
  const safeFlags =
    ts.TypeFlags.Any
    | ts.TypeFlags.Unknown
    | ts.TypeFlags.Never
    | ts.TypeFlags.Void
    | ts.TypeFlags.Undefined
    | ts.TypeFlags.Null
    | ts.TypeFlags.StringLike
    | ts.TypeFlags.NumberLike
    | ts.TypeFlags.BooleanLike
    | ts.TypeFlags.BigIntLike
    | ts.TypeFlags.ESSymbolLike
    | ts.TypeFlags.EnumLike
    | ts.TypeFlags.TypeParameter
    | ts.TypeFlags.IndexedAccess
    | ts.TypeFlags.Conditional
    | ts.TypeFlags.Substitution;
  if ((type.flags & safeFlags) !== 0) return true;
  if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) return true;
  if (checker.isArrayType(type) || checker.isTupleType(type)) return true;
  if (hasSafeBuiltinName(type, new Set())) return true;

  const toStringSym = type.getProperty('toString');
  if (!toStringSym) return false;
  const decls = toStringSym.getDeclarations();
  if (!decls || decls.length === 0) return true;
  return !decls.every(isObjectPrototypeDeclaration);
}

function usesObjectBaseToString(checker: ts.TypeChecker, type: ts.Type, seen: Set<ts.Type>): boolean {
  if (seen.has(type)) return false;
  seen.add(type);
  if (type.isUnion()) return type.types.some(t => usesObjectBaseToString(checker, t, seen));
  if (type.isIntersection()) return type.types.every(t => usesObjectBaseToString(checker, t, seen));
  return !isSafeToStringSingleType(checker, type);
}

function isNodeTestCall(expr: ts.Expression): boolean {
  let current = expr;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  if (!ts.isCallExpression(current)) return false;
  const callee = current.expression;
  if (ts.isIdentifier(callee)) {
    return NODE_TEST_CALLEES.has(callee.text);
  }
  if (ts.isPropertyAccessExpression(callee) && NODE_TEST_MODIFIERS.has(callee.name.text)) {
    let base: ts.Expression = callee.expression;
    while (ts.isPropertyAccessExpression(base)) {
      if (NODE_TEST_CALLEES.has(base.name.text)) return true;
      base = base.expression;
    }
    if (ts.isIdentifier(base) && NODE_TEST_CALLEES.has(base.text)) return true;
  }
  return false;
}

function isHandledPromiseExpression(expr: ts.Expression): boolean {
  let current = expr;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  if (ts.isVoidExpression(current) || ts.isAwaitExpression(current)) return true;
  if (isNodeTestCall(current)) return true;
  if (ts.isBinaryExpression(current)) {
    const op = current.operatorToken.kind;
    if (ASSIGNMENT_OPS.has(op)) return true;
    if (LOGICAL_OPS.has(op)) return isHandledPromiseExpression(current.right);
  }
  if (ts.isConditionalExpression(current)) {
    return isHandledPromiseExpression(current.whenTrue) && isHandledPromiseExpression(current.whenFalse);
  }
  if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression)) {
    const method = current.expression.name.text;
    if (method === 'catch' && current.arguments.length >= 1) return true;
    if (method === 'then' && current.arguments.length >= 2) return true;
  }
  return false;
}

function isStringType(type: ts.Type): boolean {
  if ((type.flags & ts.TypeFlags.StringLike) !== 0) return true;
  if (type.isUnion()) return type.types.every(isStringType);
  return false;
}

function lintSourceFile(
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  rootDir: string,
): LintViolation[] {
  const violations: LintViolation[] = [];
  const file = toPosix(relative(rootDir, sourceFile.fileName));

  const report = (pos: number, rule: LintRule, message: string): void => {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(pos);
    violations.push({ file, line: line + 1, column: character + 1, rule, message });
  };

  // 1. Scan comments for suppression directives (no-suppression)
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, sourceFile.text);
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) {
      const text = scanner.getTokenText();
      if (SUPPRESSION_RE.test(text)) {
        report(scanner.getTokenPos(), 'no-suppression', 'Disallowed TypeScript suppression comment (ts-ignore / ts-nocheck)');
      }
    }
  }

  // 2. Walk AST for type-aware and syntax rules
  const visit = (node: ts.Node): void => {
    // no-explicit-any
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      report(node.getStart(sourceFile), 'no-explicit-any', 'Unexpected explicit `any` type; use `unknown` or a concrete type');
    }

    // no-floating-promises
    if (ts.isExpressionStatement(node)) {
      const expr = node.expression;
      if (!isHandledPromiseExpression(expr)) {
        const type = checker.getTypeAtLocation(expr);
        if (isPromiseLikeType(checker, type, expr, new Set())) {
          report(
            expr.getStart(sourceFile),
            'no-floating-promises',
            'Promises must be awaited, returned, handled with `.catch(...)`, or explicitly marked with `void`',
          );
        }
      }
    }

    // await-thenable
    if (ts.isAwaitExpression(node)) {
      const type = checker.getTypeAtLocation(node.expression);
      if (!isPotentiallyThenableForAwait(checker, type, node.expression, new Set())) {
        report(
          node.getStart(sourceFile),
          'await-thenable',
          `Unexpected \`await\` of a non-thenable value (${checker.typeToString(type)})`,
        );
      }
    }

    // no-base-to-string: untagged template literals
    if (ts.isTemplateExpression(node) && !(node.parent && ts.isTaggedTemplateExpression(node.parent))) {
      for (const span of node.templateSpans) {
        const type = checker.getTypeAtLocation(span.expression);
        if (usesObjectBaseToString(checker, type, new Set())) {
          report(
            span.expression.getStart(sourceFile),
            'no-base-to-string',
            `Template expression (${checker.typeToString(type)}) uses Object.prototype.toString ("[object Object]")`,
          );
        }
      }
    }

    // no-base-to-string: String(x) and x.toString()
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === 'String' && node.arguments.length === 1) {
        const arg = node.arguments[0];
        if (arg) {
          const type = checker.getTypeAtLocation(arg);
          if (usesObjectBaseToString(checker, type, new Set())) {
            report(
              arg.getStart(sourceFile),
              'no-base-to-string',
              `String(...) argument (${checker.typeToString(type)}) uses Object.prototype.toString ("[object Object]")`,
            );
          }
        }
      } else if (
        ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'toString'
        && node.arguments.length === 0
      ) {
        const target = node.expression.expression;
        const type = checker.getTypeAtLocation(target);
        if (usesObjectBaseToString(checker, type, new Set())) {
          report(
            node.getStart(sourceFile),
            'no-base-to-string',
            `Calling .toString() on (${checker.typeToString(type)}) produces "[object Object]"`,
          );
        }
      }
    }

    // no-base-to-string: string + object
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const leftType = checker.getTypeAtLocation(node.left);
      const rightType = checker.getTypeAtLocation(node.right);
      if (isStringType(leftType) && usesObjectBaseToString(checker, rightType, new Set())) {
        report(
          node.right.getStart(sourceFile),
          'no-base-to-string',
          `String concatenation with (${checker.typeToString(rightType)}) produces "[object Object]"`,
        );
      } else if (isStringType(rightType) && usesObjectBaseToString(checker, leftType, new Set())) {
        report(
          node.left.getStart(sourceFile),
          'no-base-to-string',
          `String concatenation with (${checker.typeToString(leftType)}) produces "[object Object]"`,
        );
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return violations;
}

export function lintTypes(options: { tendriller?: string } = {}): {
  readonly filesChecked: number;
  readonly violations: readonly LintViolation[];
} {
  let paths: Record<string, string[]> | undefined;
  let peerFrom: string | undefined;

  if (options.tendriller) {
    const tendriller = resolve(options.tendriller);
    const peerPkg = resolveSharedPackage(tendriller, ROOT, '@chronolog/peer-session');
    const browserPkg = resolveSharedPackage(tendriller, ROOT, '@chronolog/browser');
    peerFrom = peerPkg.fromUpstream ? join(tendriller, 'package.json') : join(ROOT, 'package.json');
    paths = Object.assign(
      exportPaths(peerPkg.dir),
      exportPaths(browserPkg.dir),
      ...['sdk', 'kit', 'tools'].map(name => exportPaths(join(tendriller, 'dist', name))),
    );
  }

  const parseHost: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic: ts.Diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    },
  };

  const checkedFiles = new Set<string>();
  const seenKeys = new Set<string>();
  const violations: LintViolation[] = [];

  for (const project of PROJECTS) {
    const absProject = resolve(ROOT, project);
    const config = ts.getParsedCommandLineOfConfigFile(absProject, {}, parseHost);
    if (!config) throw new Error(`Cannot read ${absProject}`);
    const compilerOptions: ts.CompilerOptions = paths
      ? { ...config.options, paths }
      : config.options;
    const host = peerFrom
      ? compilerHost(compilerOptions, peerFrom)
      : ts.createCompilerHost(compilerOptions);
    const program = ts.createProgram({ rootNames: config.fileNames, options: compilerOptions, host });
    const checker = program.getTypeChecker();

    for (const sourceFile of program.getSourceFiles()) {
      if (!isRepoSourceFile(sourceFile, ROOT)) continue;
      checkedFiles.add(toPosix(relative(ROOT, sourceFile.fileName)));
      for (const violation of lintSourceFile(sourceFile, checker, ROOT)) {
        const key = `${violation.file}:${violation.line}:${violation.column}:${violation.rule}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          violations.push(violation);
        }
      }
    }
  }

  violations.sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1
    : a.line !== b.line ? a.line - b.line
    : a.column - b.column);

  return { filesChecked: checkedFiles.size, violations };
}

function main(): void {
  const { values } = parseArgs({
    options: {
      tendriller: { type: 'string' },
      json: { type: 'boolean' },
    },
  });
  const { filesChecked, violations } = lintTypes(
    values.tendriller ? { tendriller: values.tendriller } : {},
  );
  if (values.json) {
    console.log(JSON.stringify({ filesChecked, violations }, null, 2));
  } else if (violations.length === 0) {
    console.log(`lint:types OK: 0 issues across ${filesChecked} files (${PROJECTS.length} projects)`);
  } else {
    for (const v of violations) {
      console.error(`${v.file}:${v.line}:${v.column} [${v.rule}] ${v.message}`);
    }
    console.error(`\nlint:types failed: ${violations.length} issue(s) across ${filesChecked} files`);
  }
  if (violations.length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); }
  catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }
}
