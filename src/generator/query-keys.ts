import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import { toCamelCase } from "../utils/naming.js";

export interface QueryKeysGeneratorOptions {
  serviceName: string;
  operations: ClassifiedOperation[];
  queryKeyPrefix?: string[];
}

export function generateQueryKeys(
  options: QueryKeysGeneratorOptions
): { code: string; inputTypes: string[] } {
  const { serviceName, operations, queryKeyPrefix } = options;

  const serviceNameLower = toCamelCase(serviceName);

  // Build the base key
  const baseKey = queryKeyPrefix
    ? JSON.stringify(queryKeyPrefix)
    : `['${serviceNameLower}']`;

  const lines: string[] = [];
  const inputTypes: string[] = [];

  // Generate the keys factory
  lines.push(`export const ${serviceNameLower}Keys = {`);
  lines.push(`  all: ${baseKey} as const,`);

  for (const op of operations) {
    const { operationName, inputType } = op.command;
    const keyName = toCamelCase(operationName);

    if (!inputTypes.includes(inputType)) {
      inputTypes.push(inputType);
    }

    // For mutations, we typically don't include input in the key
    if (op.type === "mutation") {
      lines.push(
        `  ${keyName}: () => [...${serviceNameLower}Keys.all, '${keyName}'] as const,`
      );
    } else {
      // For queries and infinite queries, include input
      const isOptional = op.type === "infiniteQuery";
      const inputParam = isOptional
        ? `input?: ${inputType}`
        : `input: ${inputType}`;
      lines.push(
        `  ${keyName}: (${inputParam}) => [...${serviceNameLower}Keys.all, '${keyName}', input] as const,`
      );
    }
  }

  lines.push(`} as const;`);
  lines.push("");
  lines.push(`export type ${serviceName}QueryKeys = typeof ${serviceNameLower}Keys;`);

  return { code: lines.join("\n"), inputTypes };
}
