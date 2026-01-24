import { describe, it, expect } from "vitest";
import {
  classifyOperations,
  groupByType,
  type ClassifiedOperation,
} from "../src/analyzer/operation-classifier.js";
import type { ParsedCommand } from "../src/parser/command-parser.js";
import type { PaginationConfig } from "../src/parser/pagination-parser.js";

function createMockCommand(name: string): ParsedCommand {
  const operationName = name.replace(/Command$/, "");
  return {
    name,
    operationName,
    inputType: `${operationName}CommandInput`,
    outputType: `${operationName}CommandOutput`,
    inputTypeImport: `${operationName}CommandInput`,
    outputTypeImport: `${operationName}CommandOutput`,
    commandImport: name,
    sourceFile: {} as any,
  };
}

function createMockPaginationConfig(
  operationName: string
): PaginationConfig {
  return {
    operationName,
    paginatorName: `paginate${operationName}`,
    inputTokenField: "NextToken",
    outputTokenField: "NextToken",
    inputTokenType: "string | undefined",
    outputTokenType: "string | undefined",
    sourceFile: {} as any,
  };
}

describe("classifyOperations", () => {
  it("should classify Get* operations as queries", () => {
    const commands = [createMockCommand("GetItemCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("query");
    expect(result[0].command.operationName).toBe("GetItem");
  });

  it("should classify Describe* operations as queries", () => {
    const commands = [createMockCommand("DescribeTableCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("query");
  });

  it("should classify List* operations with paginators as infinite queries", () => {
    const commands = [createMockCommand("ListTablesCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();
    paginationConfigs.set("ListTables", createMockPaginationConfig("ListTables"));

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("infiniteQuery");
    expect(result[0].pagination).toBeDefined();
  });

  it("should classify List* operations without paginators as queries", () => {
    const commands = [createMockCommand("ListTablesCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("query");
  });

  it("should classify Create* operations as mutations", () => {
    const commands = [createMockCommand("CreateTableCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("mutation");
  });

  it("should classify Put* operations as mutations", () => {
    const commands = [createMockCommand("PutItemCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("mutation");
  });

  it("should classify Delete* operations as mutations", () => {
    const commands = [createMockCommand("DeleteItemCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("mutation");
  });

  it("should classify Update* operations as mutations", () => {
    const commands = [createMockCommand("UpdateItemCommand")];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("mutation");
  });

  it("should skip mutations when generateMutations is false", () => {
    const commands = [
      createMockCommand("GetItemCommand"),
      createMockCommand("PutItemCommand"),
    ];
    const paginationConfigs = new Map<string, PaginationConfig>();

    const result = classifyOperations(commands, paginationConfigs, {
      generateMutations: false,
    });

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe("query");
  });
});

describe("groupByType", () => {
  it("should group operations by type", () => {
    const operations: ClassifiedOperation[] = [
      { command: createMockCommand("GetItemCommand"), type: "query" },
      { command: createMockCommand("ListTablesCommand"), type: "infiniteQuery" },
      { command: createMockCommand("PutItemCommand"), type: "mutation" },
      { command: createMockCommand("DescribeTableCommand"), type: "query" },
    ];

    const grouped = groupByType(operations);

    expect(grouped.get("query")).toHaveLength(2);
    expect(grouped.get("infiniteQuery")).toHaveLength(1);
    expect(grouped.get("mutation")).toHaveLength(1);
  });
});
