import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";

export interface QueryKeysGeneratorOptions {
  serviceName: string;
  operations: ClassifiedOperation[];
  queryKeyPrefix?: string[];
}

export function generateQueryKeys(
  options: QueryKeysGeneratorOptions
): string {
  const { serviceName, operations, queryKeyPrefix } = options;

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const serviceNameCamel = serviceNameLower;

  // Build the base key
  const baseKey = queryKeyPrefix
    ? JSON.stringify(queryKeyPrefix)
    : `['${serviceNameLower}']`;

  const lines: string[] = [];

  // Import types
  const inputTypes = operations
    .map((op) => op.command.inputType)
    .filter((type, index, self) => self.indexOf(type) === index);

  if (inputTypes.length > 0) {
    lines.push(`import type {`);
    for (const type of inputTypes) {
      lines.push(`  ${type},`);
    }
    lines.push(`} from './types.js';`);
    lines.push("");
  }

  // Generate the keys factory
  lines.push(`export const ${serviceNameCamel}Keys = {`);
  lines.push(`  all: ${baseKey} as const,`);

  for (const op of operations) {
    const { operationName, inputType } = op.command;
    const keyName =
      operationName.charAt(0).toLowerCase() + operationName.slice(1);

    // For mutations, we typically don't include input in the key
    if (op.type === "mutation") {
      lines.push(
        `  ${keyName}: () => [...${serviceNameCamel}Keys.all, '${keyName}'] as const,`
      );
    } else {
      // For queries and infinite queries, include input
      const isOptional = op.type === "infiniteQuery";
      const inputParam = isOptional
        ? `input?: ${inputType}`
        : `input: ${inputType}`;
      lines.push(
        `  ${keyName}: (${inputParam}) => [...${serviceNameCamel}Keys.all, '${keyName}', input] as const,`
      );
    }
  }

  lines.push(`} as const;`);
  lines.push("");

  // Generate type for the keys
  lines.push(`export type ${serviceName}QueryKeys = typeof ${serviceNameCamel}Keys;`);

  return lines.join("\n");
}

export function generateQueryKeysWithoutImports(
  options: QueryKeysGeneratorOptions
): { code: string; inputTypes: string[] } {
  const { serviceName, operations, queryKeyPrefix } = options;

  const serviceNameLower =
    serviceName.charAt(0).toLowerCase() + serviceName.slice(1);
  const serviceNameCamel = serviceNameLower;

  // Build the base key
  const baseKey = queryKeyPrefix
    ? JSON.stringify(queryKeyPrefix)
    : `['${serviceNameLower}']`;

  const lines: string[] = [];
  const inputTypes: string[] = [];

  // Generate the keys factory
  lines.push(`export const ${serviceNameCamel}Keys = {`);
  lines.push(`  all: ${baseKey} as const,`);

  for (const op of operations) {
    const { operationName, inputType } = op.command;
    const keyName =
      operationName.charAt(0).toLowerCase() + operationName.slice(1);

    if (!inputTypes.includes(inputType)) {
      inputTypes.push(inputType);
    }

    // For mutations, we typically don't include input in the key
    if (op.type === "mutation") {
      lines.push(
        `  ${keyName}: () => [...${serviceNameCamel}Keys.all, '${keyName}'] as const,`
      );
    } else {
      // For queries and infinite queries, include input
      const isOptional = op.type === "infiniteQuery";
      const inputParam = isOptional
        ? `input?: ${inputType}`
        : `input: ${inputType}`;
      lines.push(
        `  ${keyName}: (${inputParam}) => [...${serviceNameCamel}Keys.all, '${keyName}', input] as const,`
      );
    }
  }

  lines.push(`} as const;`);
  lines.push("");
  lines.push(`export type ${serviceName}QueryKeys = typeof ${serviceNameCamel}Keys;`);

  return { code: lines.join("\n"), inputTypes };
}
