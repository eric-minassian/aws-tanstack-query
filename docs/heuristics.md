# Heuristics and Algorithms

## Operation Classification

The classifier determines whether each AWS SDK operation should be a `query`, `infiniteQuery`, or `mutation`.

### Decision Tree

```mermaid
flowchart TD
    START[Operation] --> PAG{Has Pagination?}
    PAG -->|Yes| INF[infiniteQuery]
    PAG -->|No| QPRE{Query Prefix?}
    QPRE -->|Yes| QUERY[query]
    QPRE -->|No| MPRE{Mutation Prefix?}
    MPRE -->|Yes| MUT[mutation]
    MPRE -->|No| DEFAULT[mutation]

    style INF fill:#4ade80
    style QUERY fill:#4ade80
    style MUT fill:#f87171
    style DEFAULT fill:#fbbf24
```

### Priority Order

```mermaid
flowchart TD
    subgraph Priority["Highest → Lowest"]
        direction TB
        P1["1. Pagination Config → infiniteQuery"]
        P2["2. Query Prefix → query"]
        P3["3. Mutation Prefix → mutation"]
        P4["4. Default → mutation"]
        P1 --> P2 --> P3 --> P4
    end
```

Pagination takes precedence. A `ListTables` operation with a paginator becomes `infiniteQuery`, not `query`.

### Query Prefixes

| Prefix | Examples |
|--------|----------|
| `Get` | GetItem, GetObject |
| `Describe` | DescribeTable, DescribeInstances |
| `List` | ListTables, ListBuckets |
| `Search` | SearchResources |
| `Scan` | Scan |
| `Query` | Query |
| `Batch` | BatchGetItem |
| `Head` | HeadObject, HeadBucket |
| `Check`, `Verify`, `Validate` | CheckCapacity, VerifyEmail |
| `Lookup`, `Find`, `Retrieve` | LookupEvents, FindMatches |

### Mutation Prefixes

| Prefix | Examples |
|--------|----------|
| `Create` | CreateTable, CreateBucket |
| `Put` | PutItem, PutObject |
| `Update` | UpdateItem, UpdateTable |
| `Delete` | DeleteItem, DeleteTable |
| `Remove` | RemoveTargets, RemoveTags |
| `Set` | SetIdentityPoolRoles |
| `Add` | AddTagsToResource |
| `Modify` | ModifyCluster |
| `Enable` | EnableRule, EnableKey |
| `Disable` | DisableRule, DisableKey |
| `Start` | StartExecution, StartJob |
| `Stop` | StopExecution, StopJob |
| `Cancel` | CancelJob, CancelCommand |
| `Terminate` | TerminateInstances |
| `Execute` | ExecuteStatement |
| `Run` | RunTask, RunInstances |
| `Invoke` | Invoke, InvokeModel |
| `Send` | SendMessage, SendEmail |
| `Publish` | Publish, PublishVersion |
| `Attach`, `Detach` | AttachPolicy, DetachPolicy |
| `Associate`, `Disassociate` | AssociateRole, DisassociateRole |
| `Tag`, `Untag` | TagResource, UntagResource |
| `Import`, `Export` | ImportTable, ExportTable |
| `Copy`, `Move` | CopyObject, MoveAccount |

### Why Mutation is the Default

Unknown operations default to `mutation` because:
1. Mutations don't auto-refetch (safer)
2. Treating a query as mutation = minor inconvenience
3. Treating a mutation as query = potential duplicate writes

---

## Pagination Token Detection

Multi-strategy approach to find pagination input/output tokens.

### Strategy Flow

```mermaid
flowchart TD
    START[Detect Pagination] --> JS[Parse JavaScript]
    JS -->|Found| DONE[Return Config]
    JS -->|Not Found| TS[Parse TypeScript]
    TS -->|Found| DONE
    TS -->|Not Found| INFER[Infer from Name]
    INFER -->|Known| DONE
    INFER -->|Unknown| DEFAULT["Default: NextToken"]
    DEFAULT --> DONE
```

### Strategy 1: JavaScript Parser (Primary)

Parses `createPaginator()` calls in compiled JS:

```javascript
export const paginateListTables = createPaginator(
  DynamoDBClient,
  ListTablesCommand,
  "ExclusiveStartTableName",  // inputToken
  "LastEvaluatedTableName",   // outputToken
);
```

### Strategy 2: TypeScript Parser

Looks for pagination config interfaces:

```typescript
export interface ListTablesPaginatorConfig {
  inputToken: 'ExclusiveStartTableName';
  outputToken: 'LastEvaluatedTableName';
}
```

### Strategy 3: Name Inference

Hardcoded patterns for known services:

| Operation | Input Token | Output Token |
|-----------|-------------|--------------|
| ListTables | ExclusiveStartTableName | LastEvaluatedTableName |
| Scan, Query | ExclusiveStartKey | LastEvaluatedKey |
| *Default* | NextToken | NextToken |

---

## Glob Pattern Matching

Used for include/exclude filtering.

### Algorithm

```typescript
function matchGlob(text: string, pattern: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped.replace(/\*/g, '.*')}$`, 'i');
  return regex.test(text);
}
```

### Filtering Flow

```mermaid
flowchart TD
    CMD[Command] --> INC{Include defined?}
    INC -->|Yes| INCM{Matches include?}
    INC -->|No| EXC
    INCM -->|No| SKIP[Skip]
    INCM -->|Yes| EXC{Exclude defined?}
    EXC -->|Yes| EXCM{Matches exclude?}
    EXC -->|No| KEEP[Keep]
    EXCM -->|Yes| SKIP
    EXCM -->|No| KEEP

    style SKIP fill:#f87171
    style KEEP fill:#4ade80
```

**Rules:**
1. Include runs first (whitelist)
2. Exclude runs second (blacklist)
3. Exclude takes precedence

### Pattern Examples

| Pattern | Matches | Doesn't Match |
|---------|---------|---------------|
| `Get*` | GetItem, GetObject | PutItem |
| `*Item` | GetItem, PutItem | GetItems |
| `*Backup*` | CreateBackup, ListBackups | Backup |

---

## Query Key Generation

### Key Structure by Type

| Type | Key Format | Rationale |
|------|------------|-----------|
| Query | `[service, op, input]` | Cache by input |
| Infinite Query | `[service, op, input?]` | Optional for flexible invalidation |
| Mutation | `[service, op]` | Mutations don't cache by input |

### Example

```typescript
export const dynamodbKeys = {
  all: ['dynamodb'] as const,
  getItem: (input) => [...dynamodbKeys.all, 'getItem', input] as const,
  listTables: (input?) => [...dynamodbKeys.all, 'listTables', input] as const,
  putItem: () => [...dynamodbKeys.all, 'putItem'] as const,
};
```

---

## Package Resolution

```mermaid
flowchart TD
    START[Package Name] --> REQ[require.resolve]
    REQ -->|Success| DONE[Return Path]
    REQ -->|Fail| NM[Check node_modules]
    NM -->|Exists| DONE
    NM -->|Missing| ERR[Throw Error]
```

Once resolved, searches for types in:
1. `dist-types/` (modern SDK)
2. `src/`
3. `types/`
4. Package root
