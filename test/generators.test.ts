import { describe, it, expect } from "vitest";
import { generateCode } from "../src/generator/codegen.js";
import type { ClassifiedOperation } from "../src/analyzer/operation-classifier.js";
import type { ParsedCommand } from "../src/parser/command-parser.js";

function createMockCommand(operationName: string): ParsedCommand {
  return {
    name: `${operationName}Command`,
    operationName,
    inputType: `${operationName}CommandInput`,
    outputType: `${operationName}CommandOutput`,
    inputTypeImport: `${operationName}CommandInput`,
    outputTypeImport: `${operationName}CommandOutput`,
    commandImport: `${operationName}Command`,
    sourceFile: {} as any,
  };
}

function createQueryOperation(operationName: string): ClassifiedOperation {
  return {
    command: createMockCommand(operationName),
    type: "query",
  };
}

function createInfiniteQueryOperation(operationName: string): ClassifiedOperation {
  return {
    command: createMockCommand(operationName),
    type: "infiniteQuery",
    pagination: {
      operationName,
      paginatorName: `paginate${operationName}`,
      inputTokenField: "NextToken",
      outputTokenField: "NextToken",
      inputTokenType: "string | undefined",
      outputTokenType: "string | undefined",
      sourceFile: {} as any,
    },
  };
}

function createMutationOperation(operationName: string): ClassifiedOperation {
  return {
    command: createMockCommand(operationName),
    type: "mutation",
  };
}

describe("generateCode", () => {
  describe("query-keys.ts", () => {
    it("should generate query keys for operations", () => {
      const operations: ClassifiedOperation[] = [
        createQueryOperation("GetItem"),
        createInfiniteQueryOperation("ListTables"),
        createMutationOperation("PutItem"),
      ];

      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations,
      });

      const code = result.queryKeys.getFullText();

      expect(code).toContain("export const dynamoDBKeys");
      expect(code).toContain("all:");
      expect(code).toContain("getItem:");
      expect(code).toContain("listTables:");
      expect(code).toContain("putItem:");
      expect(code).toContain("as const");
      expect(code).toContain("export type DynamoDBQueryKeys");
    });

    it("should use custom query key prefix", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createQueryOperation("GetItem")],
        queryKeyPrefix: ["aws", "dynamodb"],
      });

      const code = result.queryKeys.getFullText();
      expect(code).toContain('["aws","dynamodb"]');
    });

    it("should import input types", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createQueryOperation("GetItem")],
      });

      const code = result.queryKeys.getFullText();
      expect(code).toContain("import type { GetItemCommandInput }");
    });

    it("should make mutation keys return functions without input", () => {
      const result = generateCode({
        serviceName: "S3",
        clientName: "S3Client",
        clientPackage: "@aws-sdk/client-s3",
        operations: [createMutationOperation("DeleteObject")],
      });

      const code = result.queryKeys.getFullText();
      expect(code).toContain("deleteObject: () =>");
    });

    it("should make infinite query keys have optional input", () => {
      const result = generateCode({
        serviceName: "S3",
        clientName: "S3Client",
        clientPackage: "@aws-sdk/client-s3",
        operations: [createInfiniteQueryOperation("ListBuckets")],
      });

      const code = result.queryKeys.getFullText();
      expect(code).toContain("listBuckets: (input?: ListBucketsCommandInput)");
    });
  });

  describe("queries.ts", () => {
    it("should generate query options for query operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createQueryOperation("GetItem")],
      });

      const code = result.queries!.getFullText();

      expect(code).toContain("export function getItemQueryOptions");
      expect(code).toContain("client: DynamoDBClient");
      expect(code).toContain("input: GetItemCommandInput");
      expect(code).toContain("queryOptions({");
      expect(code).toContain("dynamoDBKeys.getItem(input)");
      expect(code).toContain("new GetItemCommand(input)");
      expect(code).toContain("client.send(command)");
    });

    it("should generate infinite query options for paginated operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createInfiniteQueryOperation("ListTables")],
      });

      const code = result.queries!.getFullText();

      expect(code).toContain("export function listTablesInfiniteQueryOptions");
      expect(code).toContain("Omit<ListTablesCommandInput, 'NextToken'>");
      expect(code).toContain("infiniteQueryOptions({");
      expect(code).toContain("pageParam");
      expect(code).toContain("NextToken: pageParam");
      expect(code).toContain("getNextPageParam:");
      expect(code).toContain("lastPage.NextToken");
    });

    it("should use custom pagination token fields", () => {
      const operation: ClassifiedOperation = {
        command: createMockCommand("Scan"),
        type: "infiniteQuery",
        pagination: {
          operationName: "Scan",
          paginatorName: "paginateScan",
          inputTokenField: "ExclusiveStartKey",
          outputTokenField: "LastEvaluatedKey",
          inputTokenType: "Record<string, any> | undefined",
          outputTokenType: "Record<string, any> | undefined",
          sourceFile: {} as any,
        },
      };

      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [operation],
      });

      const code = result.queries!.getFullText();

      expect(code).toContain("Omit<ScanCommandInput, 'ExclusiveStartKey'>");
      expect(code).toContain("ExclusiveStartKey: pageParam");
      expect(code).toContain("lastPage.LastEvaluatedKey");
    });

    it("should import queryOptions from tanstack", () => {
      const result = generateCode({
        serviceName: "S3",
        clientName: "S3Client",
        clientPackage: "@aws-sdk/client-s3",
        operations: [createQueryOperation("GetObject")],
      });

      const code = result.queries!.getFullText();
      expect(code).toContain("import { queryOptions } from \"@tanstack/react-query\"");
    });

    it("should import infiniteQueryOptions for paginated operations", () => {
      const result = generateCode({
        serviceName: "S3",
        clientName: "S3Client",
        clientPackage: "@aws-sdk/client-s3",
        operations: [createInfiniteQueryOperation("ListObjects")],
      });

      const code = result.queries!.getFullText();
      expect(code).toContain("infiniteQueryOptions");
    });

    it("should return null when no query operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createMutationOperation("PutItem")],
      });

      expect(result.queries).toBeNull();
    });
  });

  describe("mutations.ts", () => {
    it("should generate mutation options for mutation operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createMutationOperation("PutItem")],
      });

      const code = result.mutations!.getFullText();

      expect(code).toContain("export function putItemMutationOptions");
      expect(code).toContain("client: DynamoDBClient");
      expect(code).toContain("mutationFn:");
      expect(code).toContain("input: PutItemCommandInput");
      expect(code).toContain("new PutItemCommand(input)");
    });

    it("should return null when no mutation operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createQueryOperation("GetItem")],
      });

      expect(result.mutations).toBeNull();
    });

    it("should handle Delete operations", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createMutationOperation("DeleteItem")],
      });

      const code = result.mutations!.getFullText();
      expect(code).toContain("deleteItemMutationOptions");
      expect(code).toContain("DeleteItemCommand");
    });
  });

  describe("create-queries.ts", () => {
    it("should generate factory function", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [
          createQueryOperation("GetItem"),
          createMutationOperation("PutItem"),
        ],
      });

      const code = result.createQueries.getFullText();

      expect(code).toContain("export function createDynamoDBQueries");
      expect(code).toContain("client: DynamoDBClient");
      expect(code).toContain("getItem:");
      expect(code).toContain("putItem:");
    });

    it("should use Omit for infinite query inputs", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createInfiniteQueryOperation("ListTables")],
      });

      const code = result.createQueries.getFullText();
      expect(code).toContain("Omit<ListTablesCommandInput, 'NextToken'>");
    });

    it("should handle empty operations without generating invalid imports", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [],
      });

      const code = result.createQueries.getFullText();
      // Should not have empty import like "import type { }"
      expect(code).not.toMatch(/import\s+type\s*\{\s*\}/);
      // Should still have the client import
      expect(code).toContain("import type { DynamoDBClient }");
    });
  });

  describe("index.ts", () => {
    it("should export all modules", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [
          createQueryOperation("GetItem"),
          createMutationOperation("PutItem"),
        ],
      });

      const code = result.index.getFullText();

      expect(code).toContain("./query-keys.js");
      expect(code).toContain("./create-queries.js");
      expect(code).toContain("./queries.js");
      expect(code).toContain("./mutations.js");
    });

    it("should not export queries when none exist", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createMutationOperation("PutItem")],
      });

      const code = result.index.getFullText();

      expect(code).not.toContain("./queries.js");
      expect(code).toContain("./mutations.js");
    });

    it("should not export mutations when none exist", () => {
      const result = generateCode({
        serviceName: "DynamoDB",
        clientName: "DynamoDBClient",
        clientPackage: "@aws-sdk/client-dynamodb",
        operations: [createQueryOperation("GetItem")],
      });

      const code = result.index.getFullText();

      expect(code).toContain("./queries.js");
      expect(code).not.toContain("./mutations.js");
    });
  });
});
