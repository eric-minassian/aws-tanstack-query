import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { format } from "prettier";
import type { ClientConfig } from "../config/schema.js";
import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { generateQueryKeysWithoutImports } from "./query-keys.js";
import { generateQueryOptionsInline } from "./query-options.js";
import { generateInfiniteQueryOptionsInline } from "./infinite-query-options.js";
import { generateMutationOptionsInline } from "./mutation-options.js";

export interface GeneratorContext {
  config: ClientConfig;
  serviceName: string;
  clientName: string;
  operations: ClassifiedOperation[];
  clientPackage: string;
}

export async function generateFiles(context: GeneratorContext): Promise<void> {
  const { config, serviceName, clientName, operations, clientPackage } =
    context;
  const outputDir = config.output;

  // Create output directories
  await mkdir(outputDir, { recursive: true });
  await mkdir(join(outputDir, "queries"), { recursive: true });
  await mkdir(join(outputDir, "mutations"), { recursive: true });

  // Collect all imports
  const allTanstackImports = new Set<string>();
  const allTypeImports = new Set<string>();
  const allCommandImports = new Set<string>();

  // Generate individual files and collect code
  const queryFunctions: string[] = [];
  const mutationFunctions: string[] = [];

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);

  for (const op of operations) {
    if (op.type === "query") {
      const result = generateQueryOptionsInline({ serviceName, operation: op });
      queryFunctions.push(result.code);
      result.imports.tanstack.forEach((i) => allTanstackImports.add(i));
      result.imports.types.forEach((i) => allTypeImports.add(i));
      result.imports.commands.forEach((i) => allCommandImports.add(i));
    } else if (op.type === "infiniteQuery") {
      const result = generateInfiniteQueryOptionsInline({
        serviceName,
        operation: op,
      });
      queryFunctions.push(result.code);
      result.imports.tanstack.forEach((i) => allTanstackImports.add(i));
      result.imports.types.forEach((i) => allTypeImports.add(i));
      result.imports.commands.forEach((i) => allCommandImports.add(i));
    } else if (op.type === "mutation") {
      const result = generateMutationOptionsInline({
        serviceName,
        operation: op,
      });
      mutationFunctions.push(result.code);
      result.imports.tanstack.forEach((i) => allTanstackImports.add(i));
      result.imports.types.forEach((i) => allTypeImports.add(i));
      result.imports.commands.forEach((i) => allCommandImports.add(i));
    }
  }

  // Generate query-keys.ts
  const { code: queryKeysCode, inputTypes } = generateQueryKeysWithoutImports({
    serviceName,
    operations,
    queryKeyPrefix: config.queryKeyPrefix,
  });
  inputTypes.forEach((t) => allTypeImports.add(t));

  const queryKeysContent = buildFileContent({
    typeImports: Array.from(allTypeImports),
    clientPackage,
    code: queryKeysCode,
  });

  const shouldFormat = config.format !== false;

  await writeFormattedFile(join(outputDir, "query-keys.ts"), queryKeysContent, shouldFormat);

  // Generate queries.ts (all queries in one file)
  if (queryFunctions.length > 0) {
    const queriesContent = buildFileContent({
      tanstackImports: Array.from(allTanstackImports).filter(
        (i) => i !== "mutationOptions"
      ),
      typeImports: Array.from(allTypeImports),
      commandImports: Array.from(allCommandImports).filter((cmd) =>
        operations.some(
          (op) =>
            op.command.name === cmd &&
            (op.type === "query" || op.type === "infiniteQuery")
        )
      ),
      clientPackage,
      clientName,
      serviceName,
      queryKeysImport: `${serviceNameLower}Keys`,
      code: queryFunctions.join("\n\n"),
    });

    await writeFormattedFile(join(outputDir, "queries.ts"), queriesContent, shouldFormat);
  }

  // Generate mutations.ts (all mutations in one file)
  if (mutationFunctions.length > 0) {
    const mutationTypeImports = new Set<string>();
    const mutationCommandImports = new Set<string>();

    for (const op of operations) {
      if (op.type === "mutation") {
        mutationTypeImports.add(op.command.inputType);
        mutationCommandImports.add(op.command.name);
      }
    }

    const mutationsContent = buildFileContent({
      typeImports: Array.from(mutationTypeImports),
      commandImports: Array.from(mutationCommandImports),
      clientPackage,
      clientName,
      serviceName,
      code: mutationFunctions.join("\n\n"),
    });

    await writeFormattedFile(join(outputDir, "mutations.ts"), mutationsContent, shouldFormat);
  }

  // Generate create-queries.ts (factory function)
  const factoryContent = generateFactoryFunction(context);
  await writeFormattedFile(join(outputDir, "create-queries.ts"), factoryContent, shouldFormat);

  // Generate index.ts
  const indexContent = generateIndexFile(context, queryFunctions.length > 0, mutationFunctions.length > 0);
  await writeFormattedFile(join(outputDir, "index.ts"), indexContent, shouldFormat);
}

interface FileContentOptions {
  tanstackImports?: string[];
  typeImports?: string[];
  commandImports?: string[];
  clientPackage?: string;
  clientName?: string;
  serviceName?: string;
  queryKeysImport?: string;
  code: string;
}

function buildFileContent(options: FileContentOptions): string {
  const lines: string[] = [];

  if (options.tanstackImports && options.tanstackImports.length > 0) {
    lines.push(
      `import { ${options.tanstackImports.join(", ")} } from '@tanstack/react-query';`
    );
  }

  if (options.clientPackage && options.clientName) {
    lines.push(
      `import type { ${options.clientName} } from '${options.clientPackage}';`
    );
  }

  if (
    options.clientPackage &&
    options.typeImports &&
    options.typeImports.length > 0
  ) {
    lines.push(
      `import type { ${options.typeImports.join(", ")} } from '${options.clientPackage}';`
    );
  }

  if (
    options.clientPackage &&
    options.commandImports &&
    options.commandImports.length > 0
  ) {
    lines.push(
      `import { ${options.commandImports.join(", ")} } from '${options.clientPackage}';`
    );
  }

  if (options.queryKeysImport) {
    lines.push(`import { ${options.queryKeysImport} } from './query-keys.js';`);
  }

  if (lines.length > 0) {
    lines.push("");
  }

  lines.push(options.code);

  return lines.join("\n");
}

function generateFactoryFunction(context: GeneratorContext): string {
  const { serviceName, clientName, operations, clientPackage } = context;
  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);

  const lines: string[] = [];

  // Imports
  lines.push(`import type { ${clientName} } from '${clientPackage}';`);

  // Collect all input types
  const inputTypes = new Set<string>();
  for (const op of operations) {
    inputTypes.add(op.command.inputType);
  }
  lines.push(
    `import type { ${Array.from(inputTypes).join(", ")} } from '${clientPackage}';`
  );

  // Import query functions
  const queryOps = operations.filter(
    (op) => op.type === "query" || op.type === "infiniteQuery"
  );
  const mutationOps = operations.filter((op) => op.type === "mutation");

  if (queryOps.length > 0) {
    const queryFunctionNames = new Set<string>();
    for (const op of queryOps) {
      const funcName =
        op.command.operationName.charAt(0).toLowerCase() +
        op.command.operationName.slice(1);
      const fullName = op.type === "infiniteQuery"
        ? `${funcName}InfiniteQueryOptions`
        : `${funcName}QueryOptions`;
      queryFunctionNames.add(fullName);
    }
    lines.push(`import { ${Array.from(queryFunctionNames).join(", ")} } from './queries.js';`);
  }

  if (mutationOps.length > 0) {
    const mutationFunctionNames = new Set<string>();
    for (const op of mutationOps) {
      const funcName =
        op.command.operationName.charAt(0).toLowerCase() +
        op.command.operationName.slice(1);
      mutationFunctionNames.add(`${funcName}MutationOptions`);
    }
    lines.push(
      `import { ${Array.from(mutationFunctionNames).join(", ")} } from './mutations.js';`
    );
  }

  lines.push("");

  // Factory function
  lines.push(`export function create${serviceName}Queries(client: ${clientName}) {`);
  lines.push(`  return {`);

  // Queries
  for (const op of queryOps) {
    const funcName =
      op.command.operationName.charAt(0).toLowerCase() +
      op.command.operationName.slice(1);
    const inputType = op.command.inputType;

    if (op.type === "infiniteQuery" && op.pagination) {
      const omitType = `Omit<${inputType}, '${op.pagination.inputTokenField}'>`;
      lines.push(
        `    ${funcName}: (input: ${omitType}) => ${funcName}InfiniteQueryOptions({ client, input }),`
      );
    } else {
      lines.push(
        `    ${funcName}: (input: ${inputType}) => ${funcName}QueryOptions({ client, input }),`
      );
    }
  }

  // Mutations
  for (const op of mutationOps) {
    const funcName =
      op.command.operationName.charAt(0).toLowerCase() +
      op.command.operationName.slice(1);
    lines.push(
      `    ${funcName}: () => ${funcName}MutationOptions({ client }),`
    );
  }

  lines.push(`  };`);
  lines.push(`}`);

  return lines.join("\n");
}

function generateIndexFile(
  context: GeneratorContext,
  hasQueries: boolean,
  hasMutations: boolean
): string {
  const lines: string[] = [];

  lines.push(`// Generated by smithy-tanstack-query`);
  lines.push("");
  lines.push(`export * from './query-keys.js';`);
  lines.push(`export * from './create-queries.js';`);

  if (hasQueries) {
    lines.push(`export * from './queries.js';`);
  }

  if (hasMutations) {
    lines.push(`export * from './mutations.js';`);
  }

  return lines.join("\n");
}

async function writeFormattedFile(
  filePath: string,
  content: string,
  shouldFormat: boolean = true
): Promise<void> {
  if (!shouldFormat) {
    await writeFile(filePath, content, "utf-8");
    return;
  }

  try {
    const formatted = await format(content, {
      parser: "typescript",
      singleQuote: true,
      trailingComma: "es5",
      printWidth: 100,
    });
    await writeFile(filePath, formatted, "utf-8");
  } catch (error) {
    // If formatting fails, write unformatted
    await writeFile(filePath, content, "utf-8");
  }
}
