import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";

export interface QueryOptionsGeneratorOptions {
  serviceName: string;
  operation: ClassifiedOperation;
}

export function generateQueryOptions(
  options: QueryOptionsGeneratorOptions
): string {
  const { serviceName, operation } = options;
  const { operationName, inputType, outputType, name: commandName } =
    operation.command;

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const lines: string[] = [];

  lines.push(`import { queryOptions } from '@tanstack/react-query';`);
  lines.push(`import type { ${serviceName}Client } from '../client.js';`);
  lines.push(`import type { ${inputType} } from '../types.js';`);
  lines.push(`import { ${commandName} } from '../commands.js';`);
  lines.push(`import { ${serviceNameLower}Keys } from '../query-keys.js';`);
  lines.push("");
  lines.push(`export function ${functionName}QueryOptions({ client, input }: {`);
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`  input: ${inputType};`);
  lines.push(`}) {`);
  lines.push(`  return queryOptions({`);
  lines.push(`    queryKey: ${serviceNameLower}Keys.${functionName}(input),`);
  lines.push(`    queryFn: async () => {`);
  lines.push(`      const command = new ${commandName}(input);`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`  });`);
  lines.push(`}`);

  return lines.join("\n");
}

export function generateQueryOptionsInline(
  options: QueryOptionsGeneratorOptions
): { code: string; imports: GeneratedImports } {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const lines: string[] = [];

  lines.push(`export function ${functionName}QueryOptions({ client, input }: {`);
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`  input: ${inputType};`);
  lines.push(`}) {`);
  lines.push(`  return queryOptions({`);
  lines.push(`    queryKey: ${serviceNameLower}Keys.${functionName}(input),`);
  lines.push(`    queryFn: async () => {`);
  lines.push(`      const command = new ${commandName}(input);`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`  });`);
  lines.push(`}`);

  return {
    code: lines.join("\n"),
    imports: {
      tanstack: ["queryOptions"],
      types: [inputType],
      commands: [commandName],
    },
  };
}

export interface GeneratedImports {
  tanstack: string[];
  types: string[];
  commands: string[];
}
