import type { SourceFile, ClassDeclaration, Type } from "ts-morph";
import type { LoadedProject } from "./project-loader.js";

export interface ParsedCommand {
  name: string;
  operationName: string;
  inputType: string;
  outputType: string;
  inputTypeImport: string;
  outputTypeImport: string;
  commandImport: string;
  sourceFile: SourceFile;
}

export function parseCommands(loadedProject: LoadedProject): ParsedCommand[] {
  // Use a Map to deduplicate by operation name (same command may appear in .ts and .d.ts)
  const commandMap = new Map<string, ParsedCommand>();

  for (const file of loadedProject.commandFiles) {
    const classes = file.getClasses();

    for (const classDecl of classes) {
      const className = classDecl.getName();
      if (!className?.endsWith("Command")) continue;

      const parsed = parseCommandClass(classDecl, file);
      if (parsed && !commandMap.has(parsed.operationName)) {
        commandMap.set(parsed.operationName, parsed);
      }
    }
  }

  return Array.from(commandMap.values());
}

function parseCommandClass(
  classDecl: ClassDeclaration,
  sourceFile: SourceFile
): ParsedCommand | null {
  const className = classDecl.getName();
  if (!className) return null;

  const operationName = className.replace(/Command$/, "");

  // Find the constructor to determine input type
  const constructor = classDecl.getConstructors()[0];
  let inputType = `${operationName}CommandInput`;
  let outputType = `${operationName}CommandOutput`;

  if (constructor) {
    const params = constructor.getParameters();
    if (params.length > 0) {
      const inputParam = params[0];
      const typeNode = inputParam.getTypeNode();
      if (typeNode) {
        inputType = typeNode.getText();
      }
    }
  }

  // Try to find input/output types from the file's exports or imports
  const typeAliases = sourceFile.getTypeAliases();
  for (const alias of typeAliases) {
    const name = alias.getName();
    if (name === `${operationName}CommandInput`) {
      inputType = name;
    }
    if (name === `${operationName}CommandOutput`) {
      outputType = name;
    }
  }

  // Also check interfaces
  const interfaces = sourceFile.getInterfaces();
  for (const iface of interfaces) {
    const name = iface.getName();
    if (name === `${operationName}CommandInput`) {
      inputType = name;
    }
    if (name === `${operationName}CommandOutput`) {
      outputType = name;
    }
  }

  return {
    name: className,
    operationName,
    inputType,
    outputType,
    inputTypeImport: inputType,
    outputTypeImport: outputType,
    commandImport: className,
    sourceFile,
  };
}

export function filterCommands(
  commands: ParsedCommand[],
  include?: string[],
  exclude?: string[]
): ParsedCommand[] {
  let filtered = commands;

  if (include && include.length > 0) {
    filtered = filtered.filter((cmd) =>
      include.some((pattern) => matchGlob(cmd.operationName, pattern))
    );
  }

  if (exclude && exclude.length > 0) {
    filtered = filtered.filter(
      (cmd) => !exclude.some((pattern) => matchGlob(cmd.operationName, pattern))
    );
  }

  return filtered;
}

function matchGlob(text: string, pattern: string): boolean {
  // Glob matching - supports * (any chars) and ? (single char) wildcards
  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  const regex = new RegExp(`^${regexPattern}$`, "i");
  return regex.test(text);
}
