import { describe, it, expect } from "vitest";
import { generateQueryOptions } from "../src/generator/query-options.js";
import { generateInfiniteQueryOptions } from "../src/generator/infinite-query-options.js";
import { generateMutationOptions } from "../src/generator/mutation-options.js";
import { generateQueryKeys } from "../src/generator/query-keys.js";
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

describe("generateQueryOptions", () => {
  it("should generate query options code", () => {
    const result = generateQueryOptions({
      serviceName: "DynamoDB",
      operation: createQueryOperation("GetItem"),
    });

    expect(result.code).toMatchInlineSnapshot(`
      "export function getItemQueryOptions({ client, input }: {
        client: DynamoDBClient;
        input: GetItemCommandInput;
      }) {
        return queryOptions({
          queryKey: dynamoDBKeys.getItem(input),
          queryFn: async () => {
            const command = new GetItemCommand(input);
            return client.send(command);
          },
        });
      }"
    `);
  });

  it("should return correct imports", () => {
    const result = generateQueryOptions({
      serviceName: "S3",
      operation: createQueryOperation("GetObject"),
    });

    expect(result.imports).toEqual({
      tanstack: ["queryOptions"],
      types: ["GetObjectCommandInput"],
      commands: ["GetObjectCommand"],
    });
  });

  it("should handle service names with multiple words", () => {
    const result = generateQueryOptions({
      serviceName: "CloudFormation",
      operation: createQueryOperation("DescribeStacks"),
    });

    expect(result.code).toContain("cloudFormationKeys.describeStacks");
    expect(result.code).toContain("CloudFormationClient");
  });
});

describe("generateInfiniteQueryOptions", () => {
  it("should generate infinite query options code", () => {
    const result = generateInfiniteQueryOptions({
      serviceName: "DynamoDB",
      operation: createInfiniteQueryOperation("ListTables"),
    });

    expect(result.code).toMatchInlineSnapshot(`
      "export function listTablesInfiniteQueryOptions({ client, input }: {
        client: DynamoDBClient;
        input: Omit<ListTablesCommandInput, 'NextToken'>;
      }) {
        return infiniteQueryOptions({
          queryKey: dynamoDBKeys.listTables(input),
          queryFn: async ({ pageParam }) => {
            const command = new ListTablesCommand({
              ...input,
              NextToken: pageParam,
            });
            return client.send(command);
          },
          initialPageParam: undefined as ListTablesCommandInput['NextToken'],
          getNextPageParam: (lastPage) => lastPage.NextToken,
        });
      }"
    `);
  });

  it("should return correct imports", () => {
    const result = generateInfiniteQueryOptions({
      serviceName: "S3",
      operation: createInfiniteQueryOperation("ListObjects"),
    });

    expect(result.imports).toEqual({
      tanstack: ["infiniteQueryOptions"],
      types: ["ListObjectsCommandInput"],
      commands: ["ListObjectsCommand"],
    });
  });

  it("should throw error when pagination config is missing", () => {
    const operation: ClassifiedOperation = {
      command: createMockCommand("ListItems"),
      type: "infiniteQuery",
      // pagination is missing
    };

    expect(() =>
      generateInfiniteQueryOptions({
        serviceName: "Test",
        operation,
      })
    ).toThrow("Operation ListItems is classified as infiniteQuery but has no pagination config");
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

    const result = generateInfiniteQueryOptions({
      serviceName: "DynamoDB",
      operation,
    });

    expect(result.code).toContain("Omit<ScanCommandInput, 'ExclusiveStartKey'>");
    expect(result.code).toContain("ExclusiveStartKey: pageParam");
    expect(result.code).toContain("lastPage.LastEvaluatedKey");
  });
});

describe("generateMutationOptions", () => {
  it("should generate mutation options code", () => {
    const result = generateMutationOptions({
      serviceName: "DynamoDB",
      operation: createMutationOperation("PutItem"),
    });

    expect(result.code).toMatchInlineSnapshot(`
      "export function putItemMutationOptions({ client }: {
        client: DynamoDBClient;
      }) {
        return {
          mutationFn: async (input: PutItemCommandInput) => {
            const command = new PutItemCommand(input);
            return client.send(command);
          },
        };
      }"
    `);
  });

  it("should return correct imports", () => {
    const result = generateMutationOptions({
      serviceName: "S3",
      operation: createMutationOperation("PutObject"),
    });

    expect(result.imports).toEqual({
      tanstack: [],
      types: ["PutObjectCommandInput"],
      commands: ["PutObjectCommand"],
    });
  });

  it("should handle Delete operations", () => {
    const result = generateMutationOptions({
      serviceName: "DynamoDB",
      operation: createMutationOperation("DeleteItem"),
    });

    expect(result.code).toContain("deleteItemMutationOptions");
    expect(result.code).toContain("DeleteItemCommand");
  });
});

describe("generateQueryKeys", () => {
  it("should generate query keys for operations", () => {
    const operations: ClassifiedOperation[] = [
      createQueryOperation("GetItem"),
      createInfiniteQueryOperation("ListTables"),
      createMutationOperation("PutItem"),
    ];

    const result = generateQueryKeys({
      serviceName: "DynamoDB",
      operations,
    });

    expect(result.code).toMatchInlineSnapshot(`
      "export const dynamoDBKeys = {
        all: ['dynamoDB'] as const,
        getItem: (input: GetItemCommandInput) => [...dynamoDBKeys.all, 'getItem', input] as const,
        listTables: (input?: ListTablesCommandInput) => [...dynamoDBKeys.all, 'listTables', input] as const,
        putItem: () => [...dynamoDBKeys.all, 'putItem'] as const,
      } as const;

      export type DynamoDBQueryKeys = typeof dynamoDBKeys;"
    `);
  });

  it("should return input types", () => {
    const operations: ClassifiedOperation[] = [
      createQueryOperation("GetItem"),
      createQueryOperation("DescribeTable"),
    ];

    const result = generateQueryKeys({
      serviceName: "DynamoDB",
      operations,
    });

    expect(result.inputTypes).toContain("GetItemCommandInput");
    expect(result.inputTypes).toContain("DescribeTableCommandInput");
  });

  it("should use custom query key prefix", () => {
    const result = generateQueryKeys({
      serviceName: "DynamoDB",
      operations: [createQueryOperation("GetItem")],
      queryKeyPrefix: ["aws", "dynamodb"],
    });

    expect(result.code).toContain('all: ["aws","dynamodb"] as const');
  });

  it("should handle empty operations list", () => {
    const result = generateQueryKeys({
      serviceName: "DynamoDB",
      operations: [],
    });

    expect(result.code).toContain("dynamoDBKeys = {");
    expect(result.code).toContain("all: ['dynamoDB'] as const");
    expect(result.inputTypes).toHaveLength(0);
  });

  it("should make mutation keys return functions without input", () => {
    const result = generateQueryKeys({
      serviceName: "S3",
      operations: [createMutationOperation("DeleteObject")],
    });

    expect(result.code).toContain("deleteObject: () =>");
  });

  it("should make infinite query keys have optional input", () => {
    const result = generateQueryKeys({
      serviceName: "S3",
      operations: [createInfiniteQueryOperation("ListBuckets")],
    });

    expect(result.code).toContain("listBuckets: (input?: ListBucketsCommandInput)");
  });
});
