import type { ClassifiedOperation } from "../analyzer/operation-classifier.js";
import type { GeneratedCode } from "./templates.js";

export interface CollectedImports {
  tanstack: Set<string>;
  types: Set<string>;
  commands: Set<string>;
}

export function createImportCollector(): CollectedImports {
  return {
    tanstack: new Set(),
    types: new Set(),
    commands: new Set(),
  };
}

export function addImports(
  collector: CollectedImports,
  generated: GeneratedCode
): void {
  for (const i of generated.imports.tanstack) collector.tanstack.add(i);
  for (const i of generated.imports.types) collector.types.add(i);
  for (const i of generated.imports.commands) collector.commands.add(i);
}

export function renderImports(options: {
  tanstackImports?: string[];
  typeImports?: string[];
  commandImports?: string[];
  clientPackage: string;
  clientName?: string;
  queryKeysImport?: string;
}): string {
  const lines: string[] = [];

  if (options.tanstackImports && options.tanstackImports.length > 0) {
    lines.push(
      `import { ${options.tanstackImports.join(", ")} } from '@tanstack/react-query';`
    );
  }

  if (options.clientName) {
    lines.push(
      `import type { ${options.clientName} } from '${options.clientPackage}';`
    );
  }

  if (options.typeImports && options.typeImports.length > 0) {
    lines.push(
      `import type { ${options.typeImports.join(", ")} } from '${options.clientPackage}';`
    );
  }

  if (options.commandImports && options.commandImports.length > 0) {
    lines.push(
      `import { ${options.commandImports.join(", ")} } from '${options.clientPackage}';`
    );
  }

  if (options.queryKeysImport) {
    lines.push(`import { ${options.queryKeysImport} } from './query-keys.js';`);
  }

  return lines.join("\n");
}

export function getCommandsForOperationType(
  operations: ClassifiedOperation[],
  types: ("query" | "infiniteQuery" | "mutation")[]
): string[] {
  return operations
    .filter((op) => types.includes(op.type))
    .map((op) => op.command.name);
}

export function getTypesForOperationType(
  operations: ClassifiedOperation[],
  types: ("query" | "infiniteQuery" | "mutation")[]
): string[] {
  return operations
    .filter((op) => types.includes(op.type))
    .map((op) => op.command.inputType);
}
