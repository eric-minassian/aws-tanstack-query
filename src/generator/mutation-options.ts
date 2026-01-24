import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import type { GeneratedImports } from "./query-options.js";

export interface MutationOptionsGeneratorOptions {
  serviceName: string;
  operation: ClassifiedOperation;
}

export function generateMutationOptions(
  options: MutationOptionsGeneratorOptions
): string {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;

  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const lines: string[] = [];

  lines.push(`import type { ${serviceName}Client } from '../client.js';`);
  lines.push(`import type { ${inputType} } from '../types.js';`);
  lines.push(`import { ${commandName} } from '../commands.js';`);
  lines.push("");
  lines.push(`export function ${functionName}MutationOptions({ client }: {`);
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`}) {`);
  lines.push(`  return {`);
  lines.push(`    mutationFn: async (input: ${inputType}) => {`);
  lines.push(`      const command = new ${commandName}(input);`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`  };`);
  lines.push(`}`);

  return lines.join("\n");
}

export function generateMutationOptionsInline(
  options: MutationOptionsGeneratorOptions
): { code: string; imports: GeneratedImports } {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;

  const functionName =
    operationName.charAt(0).toLowerCase() + operationName.slice(1);

  const lines: string[] = [];

  lines.push(`export function ${functionName}MutationOptions({ client }: {`);
  lines.push(`  client: ${serviceName}Client;`);
  lines.push(`}) {`);
  lines.push(`  return {`);
  lines.push(`    mutationFn: async (input: ${inputType}) => {`);
  lines.push(`      const command = new ${commandName}(input);`);
  lines.push(`      return client.send(command);`);
  lines.push(`    },`);
  lines.push(`  };`);
  lines.push(`}`);

  return {
    code: lines.join("\n"),
    imports: {
      tanstack: [],
      types: [inputType],
      commands: [commandName],
    },
  };
}
