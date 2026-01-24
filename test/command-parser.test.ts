import { describe, it, expect } from "vitest";
import { filterCommands } from "../src/parser/command-parser.js";
import type { ParsedCommand } from "../src/parser/command-parser.js";

function createMockCommand(operationName: string): ParsedCommand {
  const commandName = `${operationName}Command`;
  return {
    name: commandName,
    operationName,
    inputType: `${operationName}CommandInput`,
    outputType: `${operationName}CommandOutput`,
    inputTypeImport: `${operationName}CommandInput`,
    outputTypeImport: `${operationName}CommandOutput`,
    commandImport: commandName,
    sourceFile: {} as any,
  };
}

describe("filterCommands", () => {
  const commands = [
    createMockCommand("GetItem"),
    createMockCommand("PutItem"),
    createMockCommand("DeleteItem"),
    createMockCommand("ListTables"),
    createMockCommand("DescribeTable"),
    createMockCommand("CreateBackup"),
    createMockCommand("DeleteBackup"),
    createMockCommand("RestoreTableFromBackup"),
  ];

  it("should return all commands when no filters are specified", () => {
    const result = filterCommands(commands);
    expect(result).toHaveLength(8);
  });

  it("should filter with include patterns", () => {
    const result = filterCommands(commands, ["Get*", "List*"]);
    expect(result).toHaveLength(2);
    expect(result.map((c) => c.operationName)).toContain("GetItem");
    expect(result.map((c) => c.operationName)).toContain("ListTables");
  });

  it("should filter with exclude patterns", () => {
    const result = filterCommands(commands, undefined, ["*Backup*"]);
    expect(result).toHaveLength(5);
    expect(result.map((c) => c.operationName)).not.toContain("CreateBackup");
    expect(result.map((c) => c.operationName)).not.toContain("DeleteBackup");
    expect(result.map((c) => c.operationName)).not.toContain(
      "RestoreTableFromBackup"
    );
  });

  it("should apply both include and exclude filters", () => {
    const result = filterCommands(commands, ["*Item", "*Table*"], ["Delete*"]);
    // Matches: GetItem, PutItem (*Item), ListTables, DescribeTable, RestoreTableFromBackup (*Table*)
    // DeleteItem is excluded by Delete*
    expect(result).toHaveLength(5);
    expect(result.map((c) => c.operationName)).toContain("GetItem");
    expect(result.map((c) => c.operationName)).toContain("PutItem");
    expect(result.map((c) => c.operationName)).toContain("ListTables");
    expect(result.map((c) => c.operationName)).toContain("DescribeTable");
    expect(result.map((c) => c.operationName)).toContain("RestoreTableFromBackup");
    expect(result.map((c) => c.operationName)).not.toContain("DeleteItem");
  });

  it("should handle exact match patterns", () => {
    const result = filterCommands(commands, ["GetItem"]);
    expect(result).toHaveLength(1);
    expect(result[0].operationName).toBe("GetItem");
  });

  it("should be case-insensitive", () => {
    const result = filterCommands(commands, ["getitem"]);
    expect(result).toHaveLength(1);
    expect(result[0].operationName).toBe("GetItem");
  });
});
