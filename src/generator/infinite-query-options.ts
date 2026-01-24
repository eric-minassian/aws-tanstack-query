import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import type { GeneratedImports } from "./query-options.js";

export interface InfiniteQueryOptionsGeneratorOptions {
  serviceName: string;
  operation: ClassifiedOperation;
}

export function generateInfiniteQueryOptions(
  options: InfiniteQueryOptionsGeneratorOptions
): string {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;
  const pagination = operation.pagination;

  if (!pagination) {
    throw new Error(
      `Operation ${operationName} is classified as infiniteQuery but has no pagination config`
    );
  }

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const { inputTokenField, outputTokenField } = pagination;

  const lines: string[] = [];

  lines.push(`import { infiniteQueryOptions } from '@tanstack/react-query';`);
  lines.push(`import type { ${serviceName}Client } from '../client.js';`);
  lines.push(`import type { ${inputType} } from '../types.js';`);
  lines.push(`import { ${commandName} } from '../commands.js';`);
  lines.push(`import { ${serviceNameLower}Keys } from '../query-keys.js';`);
  lines.push("");
  lines.push(
    `export function ${functionName}InfiniteQueryOptions({ client, input }: {`
  );
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`  input: Omit<${inputType}, '${inputTokenField}'>;`);
  lines.push(`}) {`);
  lines.push(`  return infiniteQueryOptions({`);
  lines.push(`    queryKey: ${serviceNameLower}Keys.${functionName}(input),`);
  lines.push(`    queryFn: async ({ pageParam }) => {`);
  lines.push(`      const command = new ${commandName}({`);
  lines.push(`        ...input,`);
  lines.push(`        ${inputTokenField}: pageParam,`);
  lines.push(`      });`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`    initialPageParam: undefined as ${inputType}['${inputTokenField}'],`);
  lines.push(
    `    getNextPageParam: (lastPage) => lastPage.${outputTokenField},`
  );
  lines.push(`  });`);
  lines.push(`}`);

  return lines.join("\n");
}

export function generateInfiniteQueryOptionsInline(
  options: InfiniteQueryOptionsGeneratorOptions
): { code: string; imports: GeneratedImports } {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;
  const pagination = operation.pagination;

  if (!pagination) {
    throw new Error(
      `Operation ${operationName} is classified as infiniteQuery but has no pagination config`
    );
  }

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const { inputTokenField, outputTokenField } = pagination;

  const lines: string[] = [];

  lines.push(
    `export function ${functionName}InfiniteQueryOptions({ client, input }: {`
  );
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`  input: Omit<${inputType}, '${inputTokenField}'>;`);
  lines.push(`}) {`);
  lines.push(`  return infiniteQueryOptions({`);
  lines.push(`    queryKey: ${serviceNameLower}Keys.${functionName}(input),`);
  lines.push(`    queryFn: async ({ pageParam }) => {`);
  lines.push(`      const command = new ${commandName}({`);
  lines.push(`        ...input,`);
  lines.push(`        ${inputTokenField}: pageParam,`);
  lines.push(`      });`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`    initialPageParam: undefined as ${inputType}['${inputTokenField}'],`);
  lines.push(
    `    getNextPageParam: (lastPage) => lastPage.${outputTokenField},`
  );
  lines.push(`  });`);
  lines.push(`}`);

  return {
    code: lines.join("\n"),
    imports: {
      tanstack: ["infiniteQueryOptions"],
      types: [inputType],
      commands: [commandName],
    },
  };
}
