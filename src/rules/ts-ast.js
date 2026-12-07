"use strict";

function getTsCompiler(targetDir) {
  try {
    const tsPath = require.resolve("typescript", { paths: [targetDir, process.cwd()] });
    return require(tsPath);
  } catch (err) {
    if (err && err.code === "MODULE_NOT_FOUND") {
      return null;
    }
    throw err;
  }
}

function isFetchCallExpression(expr, ts) {
  if (ts.isIdentifier(expr) && expr.text === "fetch") return true;
  if (
    ts.isPropertyAccessExpression(expr) &&
    expr.name.text === "fetch" &&
    ts.isIdentifier(expr.expression) &&
    (expr.expression.text === "window" || expr.expression.text === "globalThis" || expr.expression.text === "self")
  ) {
    return true;
  }
  return false;
}

function getPropertyNameText(prop, ts) {
  if (!prop.name) return null;
  if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) {
    return prop.name.text;
  }
  return null;
}

function hasSignalInFetchArgs(args, ts) {
  if (args.length === 0) return true;
  if (args.length === 1) return false;

  const optionsArg = args[1];
  if (!ts.isObjectLiteralExpression(optionsArg)) {
    // Variable or helper call (e.g. fetch(url, opts)) cannot be statically proven missing signal
    return true;
  }

  for (const prop of optionsArg.properties) {
    if (ts.isSpreadAssignment(prop)) return true;
    const name = getPropertyNameText(prop, ts);
    if (name === "signal") return true;
  }
  return false;
}

function scanSourceFileWithTsAst(linter, filePath, content, suppressions, ts) {
  const handledRules = new Set(["QED003", "QED004", "QED005"]);
  let sourceFile;
  try {
    sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  } catch (err) {
    handledRules.clear();
    linter.addViolation(
      "QED003/EMPTY_CATCH",
      `TypeScript parser failed (${err.message}); falling back to lexical scan.`,
      filePath
    );
    return handledRules;
  }

  const visit = (node) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    const lineNum = line + 1;

    // QED004: AST check for `as any`
    if (ts.isAsExpression(node) && node.type && node.type.kind === ts.SyntaxKind.AnyKeyword) {
      if (!suppressions.isIgnored("QED004", lineNum) && !linter.isRelaxedInContext("QED004", filePath)) {
        linter.addViolation(
          "QED004/UNSAFE_CAST",
          "[AST Verified] Loose 'as any' cast bypasses compile-time type safety.",
          filePath,
          lineNum,
          node.getText(sourceFile),
          "Use typed interfaces, unknown with type-guards, or Zod schema validation."
        );
      }
    }

    // QED003: AST check for empty catch block
    if (ts.isCatchClause(node) && node.block && node.block.statements.length === 0) {
      if (!suppressions.isIgnored("QED003", lineNum) && !linter.isRelaxedInContext("QED003", filePath)) {
        linter.addViolation(
          "QED003/EMPTY_CATCH",
          "[AST Verified] Empty catch block silently swallows exceptions, hiding defects.",
          filePath,
          lineNum,
          node.getText(sourceFile),
          "Handle with fallback, re-throw with cause (new Error('...', { cause })), or log at boundary."
        );
      }
    }

    // QED005: AST check for fetch() missing AbortSignal / signal option
    if (ts.isCallExpression(node) && isFetchCallExpression(node.expression, ts)) {
      if (!hasSignalInFetchArgs(node.arguments, ts)) {
        if (!suppressions.isIgnored("QED005", lineNum) && !linter.isRelaxedInContext("QED005", filePath)) {
          linter.addViolation(
            "QED005/MISSING_TIMEOUT",
            "[AST Verified] fetch() without AbortSignal timeout/signal causes hanging connections.",
            filePath,
            lineNum,
            node.getText(sourceFile),
            "Pass AbortSignal.timeout(ms) in options: fetch(url, { signal: AbortSignal.timeout(5000) })."
          );
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return handledRules;
}

module.exports = {
  getTsCompiler,
  scanSourceFileWithTsAst,
};
