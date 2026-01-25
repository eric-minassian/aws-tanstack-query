import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { toCamelCase } from "../utils/naming.js";

export interface TemplateContext {
  serviceName: string;
  serviceNameLower: string;
  clientName: string;
}

export interface GeneratedCode {
  code: string;
  imports: {
    tanstack: string[];
    types: string[];
    commands: string[];
  };
}

function createContext(serviceName: string): TemplateContext {
  return {
    serviceName,
    serviceNameLower: toCamelCase(serviceName),
    clientName: `${serviceName}Client`,
  };
}

export function renderQueryOptions(
  serviceName: string,
  operation: ClassifiedOperation
): GeneratedCode {
  const ctx = createContext(serviceName);
  const { operationName, inputType, name: commandName } = operation.command;
  const functionName = toCamelCase(operationName);

  const code = `
export function ${functionName}QueryOptions({ client, input }: {
  client: ${ctx.clientName};
  input: ${inputType};
}) {
  return queryOptions({
    queryKey: ${ctx.serviceNameLower}Keys.${functionName}(input),
    queryFn: async () => {
      const command = new ${commandName}(input);
      return client.send(command);
    },
  });
}`.trimStart();

  return {
    code,
    imports: {
      tanstack: ["queryOptions"],
      types: [inputType],
      commands: [commandName],
    },
  };
}

export function renderInfiniteQueryOptions(
  serviceName: string,
  operation: ClassifiedOperation
): GeneratedCode {
  const ctx = createContext(serviceName);
  const { operationName, inputType, name: commandName } = operation.command;
  const pagination = operation.pagination;

  if (!pagination) {
    throw new Error(
      `Operation ${operationName} is classified as infiniteQuery but has no pagination config`
    );
  }

  const functionName = toCamelCase(operationName);
  const { inputTokenField, outputTokenField } = pagination;

  const code = `
export function ${functionName}InfiniteQueryOptions({ client, input }: {
  client: ${ctx.clientName};
  input: Omit<${inputType}, '${inputTokenField}'>;
}) {
  return infiniteQueryOptions({
    queryKey: ${ctx.serviceNameLower}Keys.${functionName}(input),
    queryFn: async ({ pageParam }) => {
      const command = new ${commandName}({
        ...input,
        ${inputTokenField}: pageParam,
      });
      return client.send(command);
    },
    initialPageParam: undefined as ${inputType}['${inputTokenField}'],
    getNextPageParam: (lastPage) => lastPage.${outputTokenField},
  });
}`.trimStart();

  return {
    code,
    imports: {
      tanstack: ["infiniteQueryOptions"],
      types: [inputType],
      commands: [commandName],
    },
  };
}

export function renderMutationOptions(
  serviceName: string,
  operation: ClassifiedOperation
): GeneratedCode {
  const ctx = createContext(serviceName);
  const { operationName, inputType, name: commandName } = operation.command;
  const functionName = toCamelCase(operationName);

  const code = `
export function ${functionName}MutationOptions({ client }: {
  client: ${ctx.clientName};
}) {
  return {
    mutationFn: async (input: ${inputType}) => {
      const command = new ${commandName}(input);
      return client.send(command);
    },
  };
}`.trimStart();

  return {
    code,
    imports: {
      tanstack: [],
      types: [inputType],
      commands: [commandName],
    },
  };
}

export function renderQueryKeys(
  serviceName: string,
  operations: ClassifiedOperation[],
  queryKeyPrefix?: string[]
): { code: string; inputTypes: string[] } {
  const serviceNameLower = toCamelCase(serviceName);
  const baseKey = queryKeyPrefix
    ? JSON.stringify(queryKeyPrefix)
    : `['${serviceNameLower}']`;

  const inputTypes: string[] = [];
  const keyEntries: string[] = [];

  keyEntries.push(`all: ${baseKey} as const`);

  for (const op of operations) {
    const { operationName, inputType } = op.command;
    const keyName = toCamelCase(operationName);

    if (!inputTypes.includes(inputType)) {
      inputTypes.push(inputType);
    }

    if (op.type === "mutation") {
      keyEntries.push(
        `${keyName}: () => [...${serviceNameLower}Keys.all, '${keyName}'] as const`
      );
    } else {
      const isOptional = op.type === "infiniteQuery";
      const inputParam = isOptional
        ? `input?: ${inputType}`
        : `input: ${inputType}`;
      keyEntries.push(
        `${keyName}: (${inputParam}) => [...${serviceNameLower}Keys.all, '${keyName}', input] as const`
      );
    }
  }

  const code = `
export const ${serviceNameLower}Keys = {
  ${keyEntries.join(",\n  ")},
} as const;

export type ${serviceName}QueryKeys = typeof ${serviceNameLower}Keys;`.trimStart();

  return { code, inputTypes };
}

export function renderFactoryFunction(
  serviceName: string,
  clientName: string,
  operations: ClassifiedOperation[]
): string {
  const serviceNameLower = toCamelCase(serviceName);
  const methodEntries: string[] = [];

  const queryOps = operations.filter(
    (op) => op.type === "query" || op.type === "infiniteQuery"
  );
  const mutationOps = operations.filter((op) => op.type === "mutation");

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
    methodEntries.push(
      `${funcName}: () => ${funcName}MutationOptions({ client })`
    );
  }

  return `
export function create${serviceName}Queries(client: ${clientName}) {
  return {
    ${methodEntries.join(",\n    ")},
  };
}`.trimStart();
}
