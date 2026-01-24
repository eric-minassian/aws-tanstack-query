import { resolve } from "path";
import type { ClassifiedOperation } from "./analyzer/operation-classifier.js";
import { loadProject, getServiceName } from "./parser/project-loader.js";
import { parseCommands, filterCommands } from "./parser/command-parser.js";
import { parsePaginationConfigs } from "./parser/pagination-parser.js";
import { classifyOperations } from "./analyzer/operation-classifier.js";
import { generateFiles, type GeneratorContext } from "./generator/index.js";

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
}

export class SmithyTanStackQuery {
  readonly name: string;
  readonly options: SmithyTanStackQueryOptions;

  constructor(options: SmithyTanStackQueryOptions) {
    this.name = options.name;
    this.options = options;
  }

  /** Resolve package name to path via require.resolve */
  private resolveClientPath(): string {
    try {
      // Try to resolve the package to find its location
      const resolved = require.resolve(this.options.client);
      // Get the node_modules path and append the package name
      const nodeModulesIndex = resolved.lastIndexOf('node_modules');
      if (nodeModulesIndex !== -1) {
        const nodeModulesPath = resolved.substring(0, nodeModulesIndex + 'node_modules'.length);
        return resolve(nodeModulesPath, this.options.client);
      }
      // Fallback: use dirname of resolved path
      const { dirname } = require("path");
      return dirname(resolved);
    } catch {
      // Fallback: assume it's in node_modules
      return resolve('node_modules', this.options.client);
    }
  }

  async generate(): Promise<GenerateResult> {
    const clientPath = this.resolveClientPath();
    const outputDir = resolve(this.options.outDir);

    console.log(`[${this.name}] Loading project from ${this.options.client}...`);
    const loadedProject = loadProject(clientPath);

    const serviceName = this.options.name;
    const clientName = `${serviceName}Client`;

    console.log(`[${this.name}] Parsing commands...`);
    let commands = parseCommands(loadedProject);
    console.log(`[${this.name}] Found ${commands.length} commands`);

    commands = filterCommands(commands, this.options.include, this.options.exclude);
    console.log(`[${this.name}] After filtering: ${commands.length} commands`);

    console.log(`[${this.name}] Parsing pagination configs...`);
    const paginationConfigs = parsePaginationConfigs(loadedProject);
    console.log(`[${this.name}] Found ${paginationConfigs.size} paginated operations`);

    console.log(`[${this.name}] Classifying operations...`);
    const generateMutations = this.options.mutations ?? true;
    const operations = classifyOperations(commands, paginationConfigs, { generateMutations });

    const queryCount = operations.filter((op) => op.type === "query").length;
    const infiniteQueryCount = operations.filter((op) => op.type === "infiniteQuery").length;
    const mutationCount = operations.filter((op) => op.type === "mutation").length;

    console.log(`[${this.name}] Queries: ${queryCount}, Infinite: ${infiniteQueryCount}, Mutations: ${mutationCount}`);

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

    console.log(`[${this.name}] Generating files to ${outputDir}...`);
    await generateFiles(context);
    console.log(`[${this.name}] Done!`);

    return {
      serviceName,
      operations: { queries: queryCount, infiniteQueries: infiniteQueryCount, mutations: mutationCount },
      outputDir,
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
