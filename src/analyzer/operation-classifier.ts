import type { ParsedCommand } from "../parser/command-parser.js";
import type { PaginationConfig } from "../parser/pagination-parser.js";

export type OperationType = "query" | "infiniteQuery" | "mutation";

export interface ClassifiedOperation {
  command: ParsedCommand;
  type: OperationType;
  pagination?: PaginationConfig;
}

const QUERY_PREFIXES = [
  "Get",
  "Describe",
  "List",
  "Search",
  "Scan",
  "Query",
  "Fetch",
  "Read",
  "Check",
  "Verify",
  "Validate",
  "Lookup",
  "Find",
  "Retrieve",
  "Head",
  "BatchGet",  // BatchGetItem is a read operation
];

const MUTATION_PREFIXES = [
  "Create",
  "Put",
  "Update",
  "Delete",
  "Remove",
  "Set",
  "Add",
  "Modify",
  "Change",
  "Enable",
  "Disable",
  "Start",
  "Stop",
  "Cancel",
  "Terminate",
  "Execute",
  "Run",
  "Invoke",
  "Send",
  "Publish",
  "Post",
  "Submit",
  "Register",
  "Unregister",
  "Attach",
  "Detach",
  "Associate",
  "Disassociate",
  "Import",
  "Export",
  "Copy",
  "Move",
  "Tag",
  "Untag",
  "Reset",
  "Restore",
  "Revoke",
  "Grant",
  "Assume",
  "Deactivate",
  "Activate",
  "BatchWrite",    // BatchWriteItem is a write operation
  "BatchPut",      // BatchPutItem is a write operation
  "BatchDelete",   // BatchDeleteItem is a write operation
  "BatchExecute",  // BatchExecuteStatement can modify data
];

export function classifyOperations(
  commands: ParsedCommand[],
  paginationConfigs: Map<string, PaginationConfig>,
  options: { generateMutations?: boolean } = {}
): ClassifiedOperation[] {
  const { generateMutations = true } = options;
  const classified: ClassifiedOperation[] = [];

  for (const command of commands) {
    const type = classifyOperation(command, paginationConfigs);

    // Skip mutations if not generating them
    if (type === "mutation" && !generateMutations) {
      continue;
    }

    classified.push({
      command,
      type,
      pagination:
        type === "infiniteQuery"
          ? paginationConfigs.get(command.operationName)
          : undefined,
    });
  }

  return classified;
}

function classifyOperation(
  command: ParsedCommand,
  paginationConfigs: Map<string, PaginationConfig>
): OperationType {
  const { operationName } = command;

  // Check if it has a paginator - these become infinite queries
  if (paginationConfigs.has(operationName)) {
    return "infiniteQuery";
  }

  // Check for query patterns
  if (isQueryOperation(operationName)) {
    return "query";
  }

  // Check for mutation patterns
  if (isMutationOperation(operationName)) {
    return "mutation";
  }

  // Default to mutation for unknown operations (safer default)
  return "mutation";
}

function isQueryOperation(operationName: string): boolean {
  return QUERY_PREFIXES.some((prefix) => operationName.startsWith(prefix));
}

function isMutationOperation(operationName: string): boolean {
  return MUTATION_PREFIXES.some((prefix) => operationName.startsWith(prefix));
}

export function groupByType(
  operations: ClassifiedOperation[]
): Map<OperationType, ClassifiedOperation[]> {
  const grouped = new Map<OperationType, ClassifiedOperation[]>();

  for (const op of operations) {
    const list = grouped.get(op.type) || [];
    list.push(op);
    grouped.set(op.type, list);
  }

  return grouped;
}
