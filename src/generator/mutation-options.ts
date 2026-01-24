import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import type { GeneratedImports } from "./query-options.js";
import { toCamelCase } from "../utils/naming.js";

export interface MutationOptionsGeneratorOptions {
  serviceName: string;
  operation: ClassifiedOperation;
}

export function generateMutationOptions(
  options: MutationOptionsGeneratorOptions
): { code: string; imports: GeneratedImports } {
  const { serviceName, operation } = options;
  const { operationName, inputType, name: commandName } = operation.command;

  const functionName = toCamelCase(operationName);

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
