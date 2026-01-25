import { Project, type SourceFile } from "ts-morph";
import { resolve, join, basename } from "path";
import { existsSync } from "fs";

export interface LoadedProject {
  project: Project;
  sourceFiles: SourceFile[];
  basePath: string;
  commandFiles: SourceFile[];
  paginationFiles: SourceFile[];
  clientFile: SourceFile | undefined;
}

export function loadProject(inputPath: string): LoadedProject {
  const basePath = resolve(inputPath);

  if (!existsSync(basePath)) {
    throw new Error(`Input path does not exist: ${basePath}`);
  }

  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      declaration: false,
      skipLibCheck: true,
    },
  });

  // Add all TypeScript declaration files from the package
  const distPath = join(basePath, "dist-types");
  const srcPath = basePath;

  // Try dist-types first (common for AWS SDK), then fall back to src
  const searchPaths = existsSync(distPath) ? distPath : srcPath;

  project.addSourceFilesAtPaths([
    join(searchPaths, "**/*.d.ts"),
    join(searchPaths, "**/*.ts"),
  ]);

  const sourceFiles = project.getSourceFiles();

  // Find command files (files containing *Command classes)
  const commandFiles = sourceFiles.filter((file) => {
    const filePath = file.getFilePath();
    // Match files like commands/GetItemCommand.ts or GetItemCommand.d.ts
    return (
      filePath.includes("commands/") ||
      (filePath.endsWith("Command.ts") || filePath.endsWith("Command.d.ts"))
    );
  });

  // Find pagination files
  const paginationFiles = sourceFiles.filter((file) => {
    const filePath = file.getFilePath();
    return filePath.includes("pagination/");
  });

  // Find the main client file
  const clientFile = sourceFiles.find((file) => {
    const filePath = file.getFilePath();
    const fileName = file.getBaseName();
    // Match files like DynamoDBClient.ts
    return (
      fileName.endsWith("Client.ts") ||
      fileName.endsWith("Client.d.ts")
    ) && !fileName.includes("__");
  });

  return {
    project,
    sourceFiles,
    basePath,
    commandFiles,
    paginationFiles,
    clientFile,
  };
}

export function getServiceName(loadedProject: LoadedProject): string {
  if (loadedProject.clientFile) {
    const classes = loadedProject.clientFile.getClasses();
    const clientClass = classes.find((c) => c.getName()?.endsWith("Client"));
    if (clientClass) {
      const name = clientClass.getName();
      if (name) {
        return name.replace(/Client$/, "");
      }
    }
  }

  // Fallback: extract from path (use basename for cross-platform compatibility)
  const packageName = basename(loadedProject.basePath);
  // Convert client-dynamodb to DynamoDB
  return packageName
    .replace(/^client-/, "")
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}
