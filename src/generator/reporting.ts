export type Severity = "error" | "warning" | "info";

export interface ReportEntry {
  severity: Severity;
  code: string;
  message: string;
  operation?: string;
  context?: Record<string, unknown>;
}

export interface GenerationReport {
  entries: ReportEntry[];
  stats: {
    operationsParsed: number;
    queriesGenerated: number;
    infiniteQueriesGenerated: number;
    mutationsGenerated: number;
    skipped: number;
  };
}

export class Reporter {
  private entries: ReportEntry[] = [];
  private stats = {
    operationsParsed: 0,
    queriesGenerated: 0,
    infiniteQueriesGenerated: 0,
    mutationsGenerated: 0,
    skipped: 0,
  };

  error(code: string, message: string, operation?: string, context?: Record<string, unknown>): void {
    this.entries.push({ severity: "error", code, message, operation, context });
  }

  warning(code: string, message: string, operation?: string, context?: Record<string, unknown>): void {
    this.entries.push({ severity: "warning", code, message, operation, context });
  }

  info(code: string, message: string, operation?: string, context?: Record<string, unknown>): void {
    this.entries.push({ severity: "info", code, message, operation, context });
  }

  skip(operation: string, reason: string): void {
    this.stats.skipped++;
    this.warning("SKIPPED", reason, operation);
  }

  recordParsed(count: number): void {
    this.stats.operationsParsed = count;
  }

  recordGenerated(type: "query" | "infiniteQuery" | "mutation"): void {
    if (type === "query") this.stats.queriesGenerated++;
    else if (type === "infiniteQuery") this.stats.infiniteQueriesGenerated++;
    else if (type === "mutation") this.stats.mutationsGenerated++;
  }

  getReport(): GenerationReport {
    return {
      entries: [...this.entries],
      stats: { ...this.stats },
    };
  }

  hasErrors(): boolean {
    return this.entries.some((e) => e.severity === "error");
  }

  getErrors(): ReportEntry[] {
    return this.entries.filter((e) => e.severity === "error");
  }

  getWarnings(): ReportEntry[] {
    return this.entries.filter((e) => e.severity === "warning");
  }

  /** Print a summary to console (for backward compatibility) */
  printSummary(serviceName: string): void {
    const warnings = this.getWarnings();
    if (warnings.length > 0) {
      for (const w of warnings) {
        const opInfo = w.operation ? ` [${w.operation}]` : "";
        console.warn(`[${serviceName}]${opInfo} ${w.message}`);
      }
    }

    const errors = this.getErrors();
    if (errors.length > 0) {
      for (const e of errors) {
        const opInfo = e.operation ? ` [${e.operation}]` : "";
        console.error(`[${serviceName}]${opInfo} ${e.message}`);
      }
    }
  }
}

// Error codes for structured error handling
export const ErrorCodes = {
  // Parsing errors
  PACKAGE_NOT_FOUND: "PACKAGE_NOT_FOUND",
  PARSE_FAILED: "PARSE_FAILED",
  NO_COMMANDS_FOUND: "NO_COMMANDS_FOUND",

  // Pagination errors
  PAGINATION_PARSE_FAILED: "PAGINATION_PARSE_FAILED",
  MISSING_TOKEN_FIELDS: "MISSING_TOKEN_FIELDS",

  // Generation errors
  GENERATION_FAILED: "GENERATION_FAILED",
  FORMAT_FAILED: "FORMAT_FAILED",
  WRITE_FAILED: "WRITE_FAILED",

  // Skipped operations
  SKIPPED: "SKIPPED",
} as const;
