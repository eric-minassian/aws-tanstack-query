import { Project, SourceFile, VariableDeclarationKind, Writers } from "ts-morph";
import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { toCamelCase } from "../utils/naming.js";

export interface CodegenOptions {
  serviceName: string;
  clientName: string;
  clientPackage: string;
  operations: ClassifiedOperation[];
  queryKeyPrefix?: string[];
}

export interface GeneratedFiles {
  queryKeys: SourceFile;
  queries: SourceFile | null;
  mutations: SourceFile | null;
  createQueries: SourceFile;
  index: SourceFile;
}

export function generateCode(options: CodegenOptions): GeneratedFiles {
  const { serviceName, clientName, clientPackage, operations, queryKeyPrefix } = options;
  const serviceNameLower = toCamelCase(serviceName);

  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: {
      declaration: true,
    },
  });

  const queryOps = operations.filter(
    (op) => op.type === "query" || op.type === "infiniteQuery"
  );
  const mutationOps = operations.filter((op) => op.type === "mutation");

  // Generate query-keys.ts
  const queryKeysFile = generateQueryKeysFile(project, {
    serviceName,
    serviceNameLower,
    clientPackage,
    operations,
    queryKeyPrefix,
  });

  // Generate queries.ts
  const queriesFile =
    queryOps.length > 0
      ? generateQueriesFile(project, {
          serviceName,
          serviceNameLower,
          clientName,
          clientPackage,
          operations: queryOps,
        })
      : null;

  // Generate mutations.ts
  const mutationsFile =
    mutationOps.length > 0
      ? generateMutationsFile(project, {
          serviceName,
          clientName,
          clientPackage,
          operations: mutationOps,
        })
      : null;

  // Generate create-queries.ts
  const createQueriesFile = generateCreateQueriesFile(project, {
    serviceName,
    serviceNameLower,
    clientName,
    clientPackage,
    operations,
    hasQueries: queryOps.length > 0,
    hasMutations: mutationOps.length > 0,
  });

  // Generate index.ts
  const indexFile = generateIndexFile(project, {
    hasQueries: queryOps.length > 0,
    hasMutations: mutationOps.length > 0,
  });

  return {
    queryKeys: queryKeysFile,
    queries: queriesFile,
    mutations: mutationsFile,
    createQueries: createQueriesFile,
    index: indexFile,
  };
}

interface QueryKeysOptions {
  serviceName: string;
  serviceNameLower: string;
  clientPackage: string;
  operations: ClassifiedOperation[];
  queryKeyPrefix?: string[];
}

function generateQueryKeysFile(project: Project, options: QueryKeysOptions): SourceFile {
  const { serviceName, serviceNameLower, clientPackage, operations, queryKeyPrefix } = options;

  const sourceFile = project.createSourceFile("query-keys.ts");

  // Add type imports for input types
  const inputTypes = [...new Set(operations.map((op) => op.command.inputType))];
  if (inputTypes.length > 0) {
    sourceFile.addImportDeclaration({
      moduleSpecifier: clientPackage,
      namedImports: inputTypes,
      isTypeOnly: true,
    });
  }

  // Build the keys object
  const baseKey = queryKeyPrefix
    ? JSON.stringify(queryKeyPrefix)
    : `['${serviceNameLower}']`;

  const keyProperties: string[] = [`all: ${baseKey} as const`];

  for (const op of operations) {
    const keyName = toCamelCase(op.command.operationName);
    const inputType = op.command.inputType;

    if (op.type === "mutation") {
      keyProperties.push(
        `${keyName}: () => [...${serviceNameLower}Keys.all, '${keyName}'] as const`
      );
    } else {
      const isOptional = op.type === "infiniteQuery";
      const inputParam = isOptional ? `input?: ${inputType}` : `input: ${inputType}`;
      keyProperties.push(
        `${keyName}: (${inputParam}) => [...${serviceNameLower}Keys.all, '${keyName}', input] as const`
      );
    }
  }

  sourceFile.addVariableStatement({
    isExported: true,
    declarationKind: VariableDeclarationKind.Const,
    declarations: [
      {
        name: `${serviceNameLower}Keys`,
        initializer: `{\n  ${keyProperties.join(",\n  ")},\n} as const`,
      },
    ],
  });

  sourceFile.addTypeAlias({
    isExported: true,
    name: `${serviceName}QueryKeys`,
    type: `typeof ${serviceNameLower}Keys`,
  });

  return sourceFile;
}

interface QueriesOptions {
  serviceName: string;
  serviceNameLower: string;
  clientName: string;
  clientPackage: string;
  operations: ClassifiedOperation[];
}

function generateQueriesFile(project: Project, options: QueriesOptions): SourceFile {
  const { serviceName, serviceNameLower, clientName, clientPackage, operations } = options;

  const sourceFile = project.createSourceFile("queries.ts");

  // Collect tanstack imports
  const tanstackImports = new Set<string>();
  for (const op of operations) {
    if (op.type === "query") {
      tanstackImports.add("queryOptions");
    } else if (op.type === "infiniteQuery") {
      tanstackImports.add("infiniteQueryOptions");
    }
  }

  sourceFile.addImportDeclaration({
    moduleSpecifier: "@tanstack/react-query",
    namedImports: [...tanstackImports],
  });

  // Add client type import
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: [clientName],
    isTypeOnly: true,
  });

  // Add input type imports
  const inputTypes = [...new Set(operations.map((op) => op.command.inputType))];
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: inputTypes,
    isTypeOnly: true,
  });

  // Add command imports
  const commandImports = [...new Set(operations.map((op) => op.command.name))];
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: commandImports,
  });

  // Add query keys import
  sourceFile.addImportDeclaration({
    moduleSpecifier: "./query-keys.js",
    namedImports: [`${serviceNameLower}Keys`],
  });

  // Generate query functions
  for (const op of operations) {
    if (op.type === "query") {
      addQueryOptionsFunction(sourceFile, serviceName, serviceNameLower, op);
    } else if (op.type === "infiniteQuery") {
      addInfiniteQueryOptionsFunction(sourceFile, serviceName, serviceNameLower, op);
    }
  }

  return sourceFile;
}

function addQueryOptionsFunction(
  sourceFile: SourceFile,
  serviceName: string,
  serviceNameLower: string,
  op: ClassifiedOperation
): void {
  const { operationName, inputType, name: commandName } = op.command;
  const functionName = toCamelCase(operationName);
  const clientName = `${serviceName}Client`;

  sourceFile.addFunction({
    isExported: true,
    name: `${functionName}QueryOptions`,
    parameters: [
      {
        name: "{ client, input }",
        type: `{\n  client: ${clientName};\n  input: ${inputType};\n}`,
      },
    ],
    statements: `return queryOptions({
  queryKey: ${serviceNameLower}Keys.${functionName}(input),
  queryFn: async () => {
    const command = new ${commandName}(input);
    return client.send(command);
  },
});`,
  });
}

function addInfiniteQueryOptionsFunction(
  sourceFile: SourceFile,
  serviceName: string,
  serviceNameLower: string,
  op: ClassifiedOperation
): void {
  const { operationName, inputType, name: commandName } = op.command;
  const pagination = op.pagination!;
  const functionName = toCamelCase(operationName);
  const clientName = `${serviceName}Client`;
  const { inputTokenField, outputTokenField } = pagination;

  sourceFile.addFunction({
    isExported: true,
    name: `${functionName}InfiniteQueryOptions`,
    parameters: [
      {
        name: "{ client, input }",
        type: `{\n  client: ${clientName};\n  input: Omit<${inputType}, '${inputTokenField}'>;\n}`,
      },
    ],
    statements: `return infiniteQueryOptions({
  queryKey: ${serviceNameLower}Keys.${functionName}(input),
  queryFn: async ({ pageParam }) => {
    const command = new ${commandName}({
      ...input,
      ${inputTokenField}: pageParam,
    });
    return client.send(command);
  },
  initialPageParam: undefined as ${inputType}['${inputTokenField}'],
  getNextPageParam: (lastPage) => lastPage.${outputTokenField},
});`,
  });
}

interface MutationsOptions {
  serviceName: string;
  clientName: string;
  clientPackage: string;
  operations: ClassifiedOperation[];
}

function generateMutationsFile(project: Project, options: MutationsOptions): SourceFile {
  const { serviceName, clientName, clientPackage, operations } = options;

  const sourceFile = project.createSourceFile("mutations.ts");

  // Add client type import
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: [clientName],
    isTypeOnly: true,
  });

  // Add input type imports
  const inputTypes = [...new Set(operations.map((op) => op.command.inputType))];
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: inputTypes,
    isTypeOnly: true,
  });

  // Add command imports
  const commandImports = [...new Set(operations.map((op) => op.command.name))];
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: commandImports,
  });

  // Generate mutation functions
  for (const op of operations) {
    addMutationOptionsFunction(sourceFile, serviceName, op);
  }

  return sourceFile;
}

function addMutationOptionsFunction(
  sourceFile: SourceFile,
  serviceName: string,
  op: ClassifiedOperation
): void {
  const { operationName, inputType, name: commandName } = op.command;
  const functionName = toCamelCase(operationName);
  const clientName = `${serviceName}Client`;

  sourceFile.addFunction({
    isExported: true,
    name: `${functionName}MutationOptions`,
    parameters: [
      {
        name: "{ client }",
        type: `{\n  client: ${clientName};\n}`,
      },
    ],
    statements: `return {
  mutationFn: async (input: ${inputType}) => {
    const command = new ${commandName}(input);
    return client.send(command);
  },
};`,
  });
}

interface CreateQueriesOptions {
  serviceName: string;
  serviceNameLower: string;
  clientName: string;
  clientPackage: string;
  operations: ClassifiedOperation[];
  hasQueries: boolean;
  hasMutations: boolean;
}

function generateCreateQueriesFile(project: Project, options: CreateQueriesOptions): SourceFile {
  const {
    serviceName,
    serviceNameLower,
    clientName,
    clientPackage,
    operations,
    hasQueries,
    hasMutations,
  } = options;

  const sourceFile = project.createSourceFile("create-queries.ts");

  // Add client type import
  sourceFile.addImportDeclaration({
    moduleSpecifier: clientPackage,
    namedImports: [clientName],
    isTypeOnly: true,
  });

  // Add input type imports
  const inputTypes = [...new Set(operations.map((op) => op.command.inputType))];
  if (inputTypes.length > 0) {
    sourceFile.addImportDeclaration({
      moduleSpecifier: clientPackage,
      namedImports: inputTypes,
      isTypeOnly: true,
    });
  }

  // Add query function imports
  const queryOps = operations.filter((op) => op.type === "query" || op.type === "infiniteQuery");
  const mutationOps = operations.filter((op) => op.type === "mutation");

  if (hasQueries) {
    const queryFunctionNames = queryOps.map((op) => {
      const funcName = toCamelCase(op.command.operationName);
      return op.type === "infiniteQuery"
        ? `${funcName}InfiniteQueryOptions`
        : `${funcName}QueryOptions`;
    });
    sourceFile.addImportDeclaration({
      moduleSpecifier: "./queries.js",
      namedImports: [...new Set(queryFunctionNames)],
    });
  }

  if (hasMutations) {
    const mutationFunctionNames = mutationOps.map(
      (op) => `${toCamelCase(op.command.operationName)}MutationOptions`
    );
    sourceFile.addImportDeclaration({
      moduleSpecifier: "./mutations.js",
      namedImports: [...new Set(mutationFunctionNames)],
    });
  }

  // Build factory function body
  const methodEntries: string[] = [];

  for (const op of queryOps) {
    const funcName = toCamelCase(op.command.operationName);
    const inputType = op.command.inputType;

    if (op.type === "infiniteQuery" && op.pagination) {
      const omitType = `Omit<${inputType}, '${op.pagination.inputTokenField}'>`;
      methodEntries.push(
        `${funcName}: (input: ${omitType}) => ${funcName}InfiniteQueryOptions({ client, input })`
      );
    } else {
      methodEntries.push(
        `${funcName}: (input: ${inputType}) => ${funcName}QueryOptions({ client, input })`
      );
    }
  }

  for (const op of mutationOps) {
    const funcName = toCamelCase(op.command.operationName);
    methodEntries.push(`${funcName}: () => ${funcName}MutationOptions({ client })`);
  }

  sourceFile.addFunction({
    isExported: true,
    name: `create${serviceName}Queries`,
    parameters: [{ name: "client", type: clientName }],
    statements: `return {\n  ${methodEntries.join(",\n  ")},\n};`,
  });

  return sourceFile;
}

interface IndexOptions {
  hasQueries: boolean;
  hasMutations: boolean;
}

function generateIndexFile(project: Project, options: IndexOptions): SourceFile {
  const { hasQueries, hasMutations } = options;

  const sourceFile = project.createSourceFile("index.ts");

  sourceFile.addExportDeclaration({ moduleSpecifier: "./query-keys.js" });
  sourceFile.addExportDeclaration({ moduleSpecifier: "./create-queries.js" });

  if (hasQueries) {
    sourceFile.addExportDeclaration({ moduleSpecifier: "./queries.js" });
  }

  if (hasMutations) {
    sourceFile.addExportDeclaration({ moduleSpecifier: "./mutations.js" });
  }

  return sourceFile;
}
