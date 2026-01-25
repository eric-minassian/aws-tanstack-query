import { join } from "path";
import type { ClientConfig } from "../config/schema.js";
import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { toCamelCase } from "../utils/naming.js";
import {
  renderQueryOptions,
  renderInfiniteQueryOptions,
  renderMutationOptions,
  renderQueryKeys,
  renderFactoryFunction,
  type GeneratedCode,
} from "./templates.js";
import {
  createImportCollector,
  addImports,
  renderImports,
  getCommandsForOperationType,
  getTypesForOperationType,
} from "./imports.js";
import { FileWriter } from "./file-writer.js";
import { Reporter, ErrorCodes } from "./reporting.js";

export { Reporter, type GenerationReport, type ReportEntry } from "./reporting.js";

export interface GeneratorContext {
  config: ClientConfig;
  serviceName: string;
  clientName: string;
  operations: ClassifiedOperation[];
  clientPackage: string;
}

export interface GenerateFilesResult {
  reporter: Reporter;
}

export async function generateFiles(context: GeneratorContext): Promise<GenerateFilesResult> {
  const { config, serviceName, clientName, operations, clientPackage } = context;
  const reporter = new Reporter();
  const serviceNameLower = toCamelCase(serviceName);

  const fileWriter = new FileWriter({
    outputDir: config.output,
    shouldFormat: config.format !== false,
    reporter,
  });

  await fileWriter.ensureOutputDir();

  reporter.recordParsed(operations.length);

  // Collect imports and generated code
  const queryImports = createImportCollector();
  const queryFunctions: string[] = [];
  const mutationFunctions: string[] = [];

  for (const op of operations) {
    try {
      if (op.type === "query") {
        const result = renderQueryOptions(serviceName, op);
        queryFunctions.push(result.code);
        addImports(queryImports, result);
        reporter.recordGenerated("query");
      } else if (op.type === "infiniteQuery") {
        const result = renderInfiniteQueryOptions(serviceName, op);
        queryFunctions.push(result.code);
        addImports(queryImports, result);
        reporter.recordGenerated("infiniteQuery");
      } else if (op.type === "mutation") {
        const result = renderMutationOptions(serviceName, op);
        mutationFunctions.push(result.code);
        addImports(queryImports, result);
        reporter.recordGenerated("mutation");
      }
    } catch (error) {
      reporter.error(
        ErrorCodes.GENERATION_FAILED,
        `Failed to generate code: ${error instanceof Error ? error.message : String(error)}`,
        op.command.operationName
      );
    }
  }

  // Generate query-keys.ts
  const { code: queryKeysCode, inputTypes } = renderQueryKeys(
    serviceName,
    operations,
    config.queryKeyPrefix
  );

  const queryKeysContent = [
    renderImports({
      typeImports: inputTypes,
      clientPackage,
    }),
    "",
    queryKeysCode,
  ].join("\n");

  await fileWriter.writeFile("query-keys.ts", queryKeysContent);

  // Generate queries.ts
  if (queryFunctions.length > 0) {
    const queriesContent = [
      renderImports({
        tanstackImports: Array.from(queryImports.tanstack).filter(
          (i) => i !== "mutationOptions"
        ),
        typeImports: getTypesForOperationType(operations, ["query", "infiniteQuery"]),
        commandImports: getCommandsForOperationType(operations, ["query", "infiniteQuery"]),
        clientPackage,
        clientName,
        queryKeysImport: `${serviceNameLower}Keys`,
      }),
      "",
      queryFunctions.join("\n\n"),
    ].join("\n");

    await fileWriter.writeFile("queries.ts", queriesContent);
  }

  // Generate mutations.ts
  if (mutationFunctions.length > 0) {
    const mutationsContent = [
      renderImports({
        typeImports: getTypesForOperationType(operations, ["mutation"]),
        commandImports: getCommandsForOperationType(operations, ["mutation"]),
        clientPackage,
        clientName,
      }),
      "",
      mutationFunctions.join("\n\n"),
    ].join("\n");

    await fileWriter.writeFile("mutations.ts", mutationsContent);
  }

  // Generate create-queries.ts (factory function)
  const factoryContent = generateFactoryFile(context);
  await fileWriter.writeFile("create-queries.ts", factoryContent);

  // Generate index.ts
  const indexContent = generateIndexFile(queryFunctions.length > 0, mutationFunctions.length > 0);
  await fileWriter.writeFile("index.ts", indexContent);

  return { reporter };
}

function generateFactoryFile(context: GeneratorContext): string {
  const { serviceName, clientName, operations, clientPackage } = context;

  const inputTypes = [...new Set(operations.map((op) => op.command.inputType))];
  const queryOps = operations.filter(
    (op) => op.type === "query" || op.type === "infiniteQuery"
  );
  const mutationOps = operations.filter((op) => op.type === "mutation");

  const importLines: string[] = [];

  importLines.push(`import type { ${clientName} } from '${clientPackage}';`);
  importLines.push(
    `import type { ${inputTypes.join(", ")} } from '${clientPackage}';`
  );

  if (queryOps.length > 0) {
    const queryFunctionNames = queryOps.map((op) => {
      const funcName = toCamelCase(op.command.operationName);
      return op.type === "infiniteQuery"
        ? `${funcName}InfiniteQueryOptions`
        : `${funcName}QueryOptions`;
    });
    importLines.push(
      `import { ${[...new Set(queryFunctionNames)].join(", ")} } from './queries.js';`
    );
  }

  if (mutationOps.length > 0) {
    const mutationFunctionNames = mutationOps.map(
      (op) => `${toCamelCase(op.command.operationName)}MutationOptions`
    );
    importLines.push(
      `import { ${[...new Set(mutationFunctionNames)].join(", ")} } from './mutations.js';`
    );
  }

  const factoryCode = renderFactoryFunction(serviceName, clientName, operations);

  return [importLines.join("\n"), "", factoryCode].join("\n");
}

function generateIndexFile(hasQueries: boolean, hasMutations: boolean): string {
  const exports = [
    `export * from './query-keys.js';`,
    `export * from './create-queries.js';`,
  ];

  if (hasQueries) {
    exports.push(`export * from './queries.js';`);
  }

  if (hasMutations) {
    exports.push(`export * from './mutations.js';`);
  }

  return exports.join("\n");
}
