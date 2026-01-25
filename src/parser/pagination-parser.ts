import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import type { SourceFile } from "ts-morph";
import type { LoadedProject } from "./project-loader.js";

export interface PaginationConfig {
  operationName: string;
  paginatorName: string;
  inputTokenField: string;
  outputTokenField: string;
  inputTokenType: string;
  outputTokenType: string;
  sourceFile: SourceFile;
}

export function parsePaginationConfigs(
  loadedProject: LoadedProject
): Map<string, PaginationConfig> {
  const configs = new Map<string, PaginationConfig>();

  for (const file of loadedProject.paginationFiles) {
    const fileName = file.getBaseName();

    // Skip index files and non-paginator files
    if (fileName === "index.ts" || fileName === "index.d.ts") continue;
    if (!fileName.includes("Paginator")) continue;

    const parsed = parsePaginatorFile(file, loadedProject.basePath);
    if (parsed) {
      configs.set(parsed.operationName, parsed);
    }
  }

  return configs;
}

function parsePaginatorFile(sourceFile: SourceFile, basePath: string): PaginationConfig | null {
  const fileName = sourceFile.getBaseName();

  // Extract operation name from filename: ListTablesPaginator.ts -> ListTables
  const match = fileName.match(/^(.+)Paginator\.(ts|d\.ts)$/);
  if (!match) return null;

  const operationName = match[1];
  const paginatorName = `paginate${operationName}`;

  let inputTokenField = "";
  let outputTokenField = "";
  const inputTokenType = "string | undefined";
  const outputTokenType = "string | undefined";

  // First, try to read the corresponding JS file which has the actual pagination config
  // The JS files use createPaginator(Client, Command, "inputToken", "outputToken", "pageSize")
  const jsTokens = tryParseJsFile(basePath, operationName);
  if (jsTokens) {
    inputTokenField = jsTokens.input;
    outputTokenField = jsTokens.output;
  }

  // If JS parsing didn't work, try the TypeScript file
  if (!inputTokenField || !outputTokenField) {
    const tsTokens = parseFromTsFile(sourceFile, paginatorName);
    inputTokenField = inputTokenField || tsTokens.input;
    outputTokenField = outputTokenField || tsTokens.output;
  }

  // Common pagination token patterns as fallback
  if (!inputTokenField || !outputTokenField) {
    const commonPatterns = inferTokensFromOperationName(operationName);
    inputTokenField = inputTokenField || commonPatterns.input;
    outputTokenField = outputTokenField || commonPatterns.output;
  }

  // If we still don't have valid token fields, return null to avoid generating invalid code
  if (!inputTokenField || !outputTokenField) {
    console.warn(
      `[pagination] Could not determine token fields for ${operationName}, skipping infinite query generation`
    );
    return null;
  }

  return {
    operationName,
    paginatorName,
    inputTokenField,
    outputTokenField,
    inputTokenType,
    outputTokenType,
    sourceFile,
  };
}

function tryParseJsFile(basePath: string, operationName: string): { input: string; output: string } | null {
  // Try different JS file locations
  const possiblePaths = [
    join(basePath, "dist-es", "pagination", `${operationName}Paginator.js`),
    join(basePath, "dist-cjs", "pagination", `${operationName}Paginator.js`),
    join(basePath, "pagination", `${operationName}Paginator.js`),
  ];

  for (const jsPath of possiblePaths) {
    if (!existsSync(jsPath)) continue;

    try {
      const content = readFileSync(jsPath, "utf-8");

      // Match createPaginator(Client, Command, "inputToken", "outputToken", ...)
      const createPaginatorMatch = content.match(
        /createPaginator\s*\([^,]+,\s*[^,]+,\s*["']([^"']+)["'],\s*["']([^"']+)["']/
      );

      if (createPaginatorMatch) {
        return {
          input: createPaginatorMatch[1],
          output: createPaginatorMatch[2],
        };
      }

      // Also try makePagedClientRequest pattern
      const pageConfigMatch = content.match(
        /input\s*\[\s*["']([^"']+)["']\s*\].*?(?:result|output|response)\s*\[\s*["']([^"']+)["']\s*\]/s
      );

      if (pageConfigMatch) {
        return {
          input: pageConfigMatch[1],
          output: pageConfigMatch[2],
        };
      }
    } catch (error) {
      // Log warning but continue trying other paths
      console.warn(
        `[pagination] Failed to parse ${jsPath}: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  }

  return null;
}

function parseFromTsFile(sourceFile: SourceFile, paginatorName: string): { input: string; output: string } {
  let inputTokenField = "";
  let outputTokenField = "";

  // Look for the paginateConfig variable or extract from function
  const variableDeclarations = sourceFile.getVariableDeclarations();

  // Try to find the paginateConfig or similar configuration object
  for (const varDecl of variableDeclarations) {
    const initializer = varDecl.getInitializer();
    if (!initializer) continue;

    const text = initializer.getText();

    // Look for input token field
    const inputTokenMatch = text.match(/inputTokenName?:\s*["'](\w+)["']/);
    if (inputTokenMatch) {
      inputTokenField = inputTokenMatch[1];
    }

    // Look for output token field
    const outputTokenMatch = text.match(/outputTokenName?:\s*["'](\w+)["']/);
    if (outputTokenMatch) {
      outputTokenField = outputTokenMatch[1];
    }

    // Alternative patterns used in AWS SDK
    const inputMatch = text.match(/input:\s*{\s*(\w+)/);
    if (inputMatch && !inputTokenField) {
      inputTokenField = inputMatch[1];
    }

    const outputMatch = text.match(/output:\s*{\s*(\w+)/);
    if (outputMatch && !outputTokenField) {
      outputTokenField = outputMatch[1];
    }
  }

  // If we couldn't find tokens from config, try to infer from function body
  if (!inputTokenField || !outputTokenField) {
    const functions = sourceFile.getFunctions();
    for (const func of functions) {
      const funcName = func.getName();
      if (funcName !== paginatorName) continue;

      const body = func.getBody()?.getText() || "";

      // Look for patterns like input.NextToken or result.NextToken
      const inputPattern = body.match(
        /input\.(\w+Token|\w+Marker|\w+Key|Exclusive\w+|\w+Cursor)/i
      );
      if (inputPattern && !inputTokenField) {
        inputTokenField = inputPattern[1];
      }

      const outputPattern = body.match(
        /(?:result|output|response)\.(\w+Token|\w+Marker|\w+Key|LastEvaluated\w+|\w+Cursor)/i
      );
      if (outputPattern && !outputTokenField) {
        outputTokenField = outputPattern[1];
      }
    }
  }

  return { input: inputTokenField, output: outputTokenField };
}

function inferTokensFromOperationName(operationName: string): {
  input: string;
  output: string;
} {
  // Common patterns in AWS SDK
  const patterns: Record<string, { input: string; output: string }> = {
    ListTables: {
      input: "ExclusiveStartTableName",
      output: "LastEvaluatedTableName",
    },
    Scan: {
      input: "ExclusiveStartKey",
      output: "LastEvaluatedKey",
    },
    Query: {
      input: "ExclusiveStartKey",
      output: "LastEvaluatedKey",
    },
  };

  return patterns[operationName] || { input: "NextToken", output: "NextToken" };
}

export function hasPaginator(
  paginationConfigs: Map<string, PaginationConfig>,
  operationName: string
): boolean {
  return paginationConfigs.has(operationName);
}
