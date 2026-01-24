import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { toCamelCase } from "../utils/naming.js";

export interface QueryOptionsGeneratorOptions {
  serviceName: string;
  operation: ClassifiedOperation;
}

export interface GeneratedImports {
  tanstack: string[];
  types: string[];
  commands: string[];
}

export function generateQueryOptions(
  options: QueryOptionsGeneratorOptions
): { code: string; imports: GeneratedImports } {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;

  const serviceNameLower = toCamelCase(serviceName);
  const functionName = toCamelCase(operationName);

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
