import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import { Project } from "ts-morph";
import {
  parsePaginationConfigs,
  hasPaginator,
  type PaginationConfig,
} from "../src/parser/pagination-parser.js";
import type { LoadedProject } from "../src/parser/project-loader.js";

const TEST_DIR = join(process.cwd(), "test", ".test-fixtures");

function createTestProject(files: Record<string, string>): LoadedProject {
  const project = new Project({ useInMemoryFileSystem: true });

  const paginationFiles = [];
  const sourceFiles = [];

  for (const [path, content] of Object.entries(files)) {
    const sourceFile = project.createSourceFile(path, content);
    sourceFiles.push(sourceFile);
    if (path.includes("Paginator")) {
      paginationFiles.push(sourceFile);
    }
  }

  return {
    project,
    sourceFiles,
    basePath: TEST_DIR,
    clientFile: project.createSourceFile("client.d.ts", "export class TestClient {}"),
    commandFiles: [],
    paginationFiles,
  };
}

describe("hasPaginator", () => {
  it("should return true when operation has a paginator", () => {
    const configs = new Map<string, PaginationConfig>();
    configs.set("ListItems", {
      operationName: "ListItems",
      paginatorName: "paginateListItems",
      inputTokenField: "NextToken",
      outputTokenField: "NextToken",
      inputTokenType: "string | undefined",
      outputTokenType: "string | undefined",
      sourceFile: {} as any,
    });

    expect(hasPaginator(configs, "ListItems")).toBe(true);
  });

  it("should return false when operation does not have a paginator", () => {
    const configs = new Map<string, PaginationConfig>();

    expect(hasPaginator(configs, "GetItem")).toBe(false);
  });
});

describe("parsePaginationConfigs", () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
    mkdirSync(join(TEST_DIR, "dist-es", "pagination"), { recursive: true });
  });

  afterEach(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it("should skip index files", () => {
    const loadedProject = createTestProject({
      "pagination/index.ts": "export * from './ListItemsPaginator';",
      "pagination/index.d.ts": "export * from './ListItemsPaginator';",
    });

    const configs = parsePaginationConfigs(loadedProject);
    expect(configs.size).toBe(0);
  });

  it("should skip non-paginator files", () => {
    const loadedProject = createTestProject({
      "pagination/utils.ts": "export const helper = () => {};",
    });

    const configs = parsePaginationConfigs(loadedProject);
    expect(configs.size).toBe(0);
  });

  it("should parse paginator files and extract operation name", () => {
    const loadedProject = createTestProject({
      "pagination/ListItemsPaginator.d.ts": `
        export const paginateListItems: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    expect(configs.size).toBe(1);
    expect(configs.has("ListItems")).toBe(true);

    const config = configs.get("ListItems")!;
    expect(config.operationName).toBe("ListItems");
    expect(config.paginatorName).toBe("paginateListItems");
  });

  it("should use default NextToken when no specific tokens found", () => {
    const loadedProject = createTestProject({
      "pagination/ListWidgetsPaginator.d.ts": `
        export const paginateListWidgets: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("ListWidgets")!;

    expect(config.inputTokenField).toBe("NextToken");
    expect(config.outputTokenField).toBe("NextToken");
  });

  it("should use known patterns for common operations", () => {
    const loadedProject = createTestProject({
      "pagination/ListTablesPaginator.d.ts": `
        export const paginateListTables: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("ListTables")!;

    expect(config.inputTokenField).toBe("ExclusiveStartTableName");
    expect(config.outputTokenField).toBe("LastEvaluatedTableName");
  });

  it("should use known patterns for Scan operation", () => {
    const loadedProject = createTestProject({
      "pagination/ScanPaginator.d.ts": `
        export const paginateScan: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("Scan")!;

    expect(config.inputTokenField).toBe("ExclusiveStartKey");
    expect(config.outputTokenField).toBe("LastEvaluatedKey");
  });

  it("should use known patterns for Query operation", () => {
    const loadedProject = createTestProject({
      "pagination/QueryPaginator.d.ts": `
        export const paginateQuery: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("Query")!;

    expect(config.inputTokenField).toBe("ExclusiveStartKey");
    expect(config.outputTokenField).toBe("LastEvaluatedKey");
  });

  it("should parse tokens from JS file with createPaginator pattern", () => {
    // Create JS file with createPaginator pattern
    writeFileSync(
      join(TEST_DIR, "dist-es", "pagination", "ListResourcesPaginator.js"),
      `
      import { createPaginator } from "@smithy/core";
      export const paginateListResources = createPaginator(
        Client,
        ListResourcesCommand,
        "ContinuationToken",
        "NextContinuationToken",
        "MaxResults"
      );
      `
    );

    const loadedProject = createTestProject({
      "pagination/ListResourcesPaginator.d.ts": `
        export const paginateListResources: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("ListResources")!;

    expect(config.inputTokenField).toBe("ContinuationToken");
    expect(config.outputTokenField).toBe("NextContinuationToken");
  });

  it("should parse tokens from TS file with config object", () => {
    const loadedProject = createTestProject({
      "pagination/ListObjectsPaginator.d.ts": `
        const paginateConfig = {
          inputTokenName: "Marker",
          outputTokenName: "NextMarker",
        };
        export const paginateListObjects: any;
      `,
    });

    const configs = parsePaginationConfigs(loadedProject);
    const config = configs.get("ListObjects")!;

    expect(config.inputTokenField).toBe("Marker");
    expect(config.outputTokenField).toBe("NextMarker");
  });

  it("should handle multiple paginator files", () => {
    const loadedProject = createTestProject({
      "pagination/ListItemsPaginator.d.ts": "export const paginateListItems: any;",
      "pagination/ListUsersPaginator.d.ts": "export const paginateListUsers: any;",
      "pagination/ScanPaginator.d.ts": "export const paginateScan: any;",
    });

    const configs = parsePaginationConfigs(loadedProject);

    expect(configs.size).toBe(3);
    expect(configs.has("ListItems")).toBe(true);
    expect(configs.has("ListUsers")).toBe(true);
    expect(configs.has("Scan")).toBe(true);
  });
});
