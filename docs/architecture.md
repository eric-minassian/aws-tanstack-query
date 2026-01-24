# Architecture

## Pipeline Overview

```mermaid
flowchart LR
    subgraph Input
        PKG[AWS SDK Package]
    end

    subgraph Parsing
        LOAD[Project Loader]
        CMD[Command Parser]
        PAG[Pagination Parser]
    end

    subgraph Processing
        FILT[Glob Filter]
        CLASS[Operation Classifier]
    end

    subgraph Output
        GEN[Code Generator]
        FILES[TypeScript Files]
    end

    PKG --> LOAD
    LOAD --> CMD
    LOAD --> PAG
    CMD --> FILT
    FILT --> CLASS
    PAG --> CLASS
    CLASS --> GEN
    GEN --> FILES
```

## Components

### Project Loader
Uses **ts-morph** to load AWS SDK TypeScript definitions. Identifies command files (`*Command` classes), pagination files, and the main client file.

### Command Parser
Extracts command metadata from the AST:
- Command name (`GetItemCommand`)
- Operation name (`GetItem`)
- Input/output types (`GetItemCommandInput`, `GetItemCommandOutput`)

### Pagination Parser
Detects pagination configuration for operations. See [Heuristics](./heuristics.md#pagination-token-detection) for detection strategies.

### Operation Classifier
Categorizes operations as `query`, `infiniteQuery`, or `mutation`. See [Heuristics](./heuristics.md#operation-classification) for the decision tree.

### Code Generator
Generates five TypeScript files:

| File | Contents |
|------|----------|
| `query-keys.ts` | Query key factory |
| `queries.ts` | Query and infinite query options |
| `mutations.ts` | Mutation options |
| `create-queries.ts` | Factory function |
| `index.ts` | Re-exports |

## Directory Structure

```
src/
├── index.ts                    # Public API
├── cli.ts                      # CLI commands
├── generator-class.ts          # Main orchestrator
├── parser/
│   ├── project-loader.ts
│   ├── command-parser.ts
│   └── pagination-parser.ts
├── analyzer/
│   └── operation-classifier.ts
└── generator/
    ├── index.ts
    ├── query-keys.ts
    ├── query-options.ts
    ├── infinite-query-options.ts
    └── mutation-options.ts
```
