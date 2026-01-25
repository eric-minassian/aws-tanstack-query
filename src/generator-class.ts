import { resolve, dirname, join } from "path";
import { createRequire } from "module";
import { pathToFileURL } from "url";
import type { ClassifiedOperation } from "./analyzer/operation-classifier.js";
import { loadProject, getServiceName } from "./parser/project-loader.js";
import { parseCommands, filterCommands } from "./parser/command-parser.js";
import { parsePaginationConfigs } from "./parser/pagination-parser.js";
import { classifyOperations } from "./analyzer/operation-classifier.js";
import {
  generateFiles,
  type GeneratorContext,
  type GenerationReport,
  type ReportEntry,
} from "./generator/index.js";

// Re-export report types for consumers
export type { GenerationReport, ReportEntry };

export interface SmithyTanStackQueryOptions {
  /** Service name used in generated code (e.g., 'DynamoDB', 'S3') */
  name: string;
  /** Package name of the AWS SDK client (e.g., '@aws-sdk/client-dynamodb') */
  client: string;
  /** Output directory for generated files */
  outDir: string;
  /** Glob patterns to include operations (e.g., ['Get*', 'Put*']) */
  include?: string[];
  /** Glob patterns to exclude operations (e.g., ['*Backup*']) */
  exclude?: string[];
  /** Generate mutation options (default: true) */
  mutations?: boolean;
  /** Custom prefix for query keys */
  queryKeyPrefix?: string[];
  /** Format output with Prettier (default: true) */
  format?: boolean;
}

export interface GenerateResult {
  serviceName: string;
  operations: {
    queries: number;
    infiniteQueries: number;
    mutations: number;
  };
  outputDir: string;
  /** Structured report with warnings, errors, and statistics */
  report: GenerationReport;
}

export class SmithyTanStackQuery {
  readonly name: string;
  readonly options: SmithyTanStackQueryOptions;

  constructor(options: SmithyTanStackQueryOptions) {
    // Validate required options
    if (!options.name?.trim()) {
      throw new Error("SmithyTanStackQuery: 'name' is required and cannot be empty");
    }
    if (!options.client?.trim()) {
      throw new Error("SmithyTanStackQuery: 'client' is required and cannot be empty");
    }
    if (!options.outDir?.trim()) {
      throw new Error("SmithyTanStackQuery: 'outDir' is required and cannot be empty");
    }

    this.name = options.name;
    this.options = options;
  }

  /** Resolve package name to path via require.resolve */
  private resolveClientPath(): string {
    // Create require function relative to the user's project (cwd), not the library
    const userRequire = createRequire(pathToFileURL(join(process.cwd(), "package.json")).href);

    try {
      // Try to resolve the package to find its location
      const resolved = userRequire.resolve(this.options.client);
      // Get the node_modules path and append the package name
      const nodeModulesIndex = resolved.lastIndexOf("node_modules");
      if (nodeModulesIndex !== -1) {
        const nodeModulesPath = resolved.substring(0, nodeModulesIndex + "node_modules".length);
        return resolve(nodeModulesPath, this.options.client);
      }
      // Fallback: use dirname of resolved path
      return dirname(resolved);
    } catch {
      // Fallback: assume it's in node_modules relative to cwd
      return resolve(process.cwd(), "node_modules", this.options.client);
    }
  }

  async generate(): Promise<GenerateResult> {
    const clientPath = this.resolveClientPath();
    const outputDir = resolve(this.options.outDir);

    const loadedProject = loadProject(clientPath);

    const serviceName = this.options.name;
    const clientName = `${serviceName}Client`;

    let commands = parseCommands(loadedProject);
    commands = filterCommands(commands, this.options.include, this.options.exclude);

    const paginationConfigs = parsePaginationConfigs(loadedProject);

    const generateMutations = this.options.mutations ?? true;
    const operations = classifyOperations(commands, paginationConfigs, { generateMutations });

    const context: GeneratorContext = {
      config: {
        input: clientPath,
        output: outputDir,
        serviceName,
        include: this.options.include,
        exclude: this.options.exclude,
        generateMutations,
        queryKeyPrefix: this.options.queryKeyPrefix,
        format: this.options.format,
      },
      serviceName,
      clientName,
      operations,
      clientPackage: this.options.client,
    };

    const { reporter } = await generateFiles(context);
    const report = reporter.getReport();

    // Print warnings/errors if any
    reporter.printSummary(this.name);

    return {
      serviceName,
      operations: {
        queries: report.stats.queriesGenerated,
        infiniteQueries: report.stats.infiniteQueriesGenerated,
        mutations: report.stats.mutationsGenerated,
      },
      outputDir,
      report,
    };
  }

  /** Get classified operations without generating files (for inspection) */
  async getOperations(): Promise<ClassifiedOperation[]> {
    const clientPath = this.resolveClientPath();
    const loadedProject = loadProject(clientPath);
    let commands = parseCommands(loadedProject);
    commands = filterCommands(commands, this.options.include, this.options.exclude);
    const paginationConfigs = parsePaginationConfigs(loadedProject);
    return classifyOperations(commands, paginationConfigs, {
      generateMutations: this.options.mutations ?? true,
    });
  }
}

/** Generate from one or more SmithyTanStackQuery instances */
export async function generate(
  generators: SmithyTanStackQuery | SmithyTanStackQuery[]
): Promise<GenerateResult[]> {
  const arr = Array.isArray(generators) ? generators : [generators];
  const results: GenerateResult[] = [];
  for (const gen of arr) {
    results.push(await gen.generate());
  }
  return results;
}
