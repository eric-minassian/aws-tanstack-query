#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "path";
import { existsSync } from "fs";
import { SmithyTanStackQuery, generate } from "./index.js";

const program = new Command();

program
  .name("smithy-tanstack-query")
  .description("Generate TanStack Query options from Smithy-generated TypeScript clients")
  .version("0.1.0");

program
  .command("generate")
  .description("Generate TanStack Query options")
  .option("-c, --config <path>", "Path to config file")
  .action(async (options) => {
    try {
      let configPath: string | null = null;

      if (options.config) {
        configPath = resolve(options.config);
        if (!existsSync(configPath)) {
          console.error(`Config file not found: ${configPath}`);
          process.exit(1);
        }
      } else {
        // Try default config paths
        for (const name of ["smithy-query.config.ts", "smithy-query.config.js", "smithy-query.config.mjs"]) {
          const p = resolve(name);
          if (existsSync(p)) {
            configPath = p;
            break;
          }
        }
      }

      if (!configPath) {
        console.error("No config file found. Create smithy-query.config.ts or specify with -c");
        process.exit(1);
      }

      const { pathToFileURL } = await import("url");
      const configModule = await import(pathToFileURL(configPath).href);
      const exported = configModule.default;

      // Must be SmithyTanStackQuery instance(s)
      if (!(exported instanceof SmithyTanStackQuery) && !Array.isArray(exported)) {
        console.error("Config must export a SmithyTanStackQuery instance or array of instances");
        process.exit(1);
      }

      const results = await generate(exported);

      console.log("\nGeneration complete!");
      for (const r of results) {
        console.log(`  ${r.serviceName}: ${r.operations.queries} queries, ${r.operations.infiniteQueries} infinite, ${r.operations.mutations} mutations`);
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Unknown error");
      process.exit(1);
    }
  });

program
  .command("init")
  .description("Create a smithy-query.config.ts file")
  .action(async () => {
    const configPath = resolve("smithy-query.config.ts");
    if (existsSync(configPath)) {
      console.error("Config file already exists");
      process.exit(1);
    }

    const content = `import { SmithyTanStackQuery, generate } from 'smithy-tanstack-query';

const dynamodb = new SmithyTanStackQuery({
  name: 'DynamoDB',
  client: '@aws-sdk/client-dynamodb',
  outDir: './src/generated/dynamodb',
  // include: ['Get*', 'Put*', 'Delete*', 'Query', 'Scan'],
});

// Add more clients as needed:
// const s3 = new SmithyTanStackQuery({
//   name: 'S3',
//   client: '@aws-sdk/client-s3',
//   outDir: './src/generated/s3',
// });

// Run with: bun run smithy-query.config.ts
await generate([dynamodb]);

// Or export for CLI: npx smithy-tanstack-query generate
export default [dynamodb];
`;

    const { writeFile } = await import("fs/promises");
    await writeFile(configPath, content, "utf-8");
    console.log("Created smithy-query.config.ts");
  });

program.parse();
