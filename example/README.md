# smithy-tanstack-query Example

This example demonstrates how to use `smithy-tanstack-query` to generate type-safe TanStack Query options from AWS SDK clients.

## Setup

```bash
# Install dependencies
bun install

# Generate the query options
bun run generate
```

## Configuration

Create a `generate.ts` file (or any name you prefer):

```typescript
import { SmithyTanStackQuery, generate } from 'smithy-tanstack-query';

const dynamodb = new SmithyTanStackQuery({
  name: 'DynamoDB',
  client: '@aws-sdk/client-dynamodb',
  outDir: './src/generated/dynamodb',
  include: ['Get*', 'Put*', 'Delete*', 'Query', 'Scan'],
});

const s3 = new SmithyTanStackQuery({
  name: 'S3',
  client: '@aws-sdk/client-s3',
  outDir: './src/generated/s3',
});

// Option 1: Generate all at once
await generate([dynamodb, s3]);

// Option 2: Generate individually
await dynamodb.generate();
await s3.generate();

// Option 3: Export for CLI to pick up
export default [dynamodb, s3];
```

**Usage:**
```bash
# Run directly with bun/tsx (recommended)
bun run generate.ts

# Or use CLI to find and run config
npx smithy-tanstack-query generate
```

## Generated Files

After running generation, you'll have:

```
src/generated/dynamodb/
├── index.ts              # Re-exports everything
├── query-keys.ts         # Query key factory
├── queries.ts            # queryOptions & infiniteQueryOptions
├── mutations.ts          # Mutation options
└── create-queries.ts     # Factory function
```

## Usage Patterns

### 1. Direct Query Options

```typescript
import { useQuery } from '@tanstack/react-query';
import { getItemQueryOptions } from './generated/dynamodb';
import { dynamoDBClient } from './client';

function useGetItem(tableName: string, key: Record<string, any>) {
  return useQuery(
    getItemQueryOptions({
      client: dynamoDBClient,
      input: { TableName: tableName, Key: key },
    })
  );
}
```

### 2. Factory Function

```typescript
import { createDynamoDBQueries } from './generated/dynamodb';

const queries = createDynamoDBQueries(dynamoDBClient);

// Use in components
const { data } = useQuery(queries.getItem({ TableName: 'users', Key: { id: { S: '123' } } }));
const { data, fetchNextPage } = useInfiniteQuery(queries.scan({ TableName: 'users' }));
```

### 3. Mutations with Invalidation

```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { putItemMutationOptions, dynamoDBKeys } from './generated/dynamodb';

function usePutItem() {
  const queryClient = useQueryClient();

  return useMutation({
    ...putItemMutationOptions({ client: dynamoDBClient }),
    onSuccess: (_data, variables) => {
      // Use query keys directly for invalidation
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.getItem(variables) });
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.query() });
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.scan() });
    },
  });
}
```

## API Reference

### SmithyTanStackQuery Options

| Option | Type | Description |
|--------|------|-------------|
| `name` | `string` | Service name used in generated code (e.g., 'DynamoDB') |
| `client` | `string` | Package name of the AWS SDK client (e.g., '@aws-sdk/client-dynamodb') |
| `outDir` | `string` | Output directory for generated files |
| `include` | `string[]` | Glob patterns to include operations (e.g., ['Get*', 'Put*']) |
| `exclude` | `string[]` | Glob patterns to exclude operations (e.g., ['*Backup*']) |
| `mutations` | `boolean` | Generate mutation options (default: true) |
| `queryKeyPrefix` | `string[]` | Custom prefix for query keys |

## Type Safety

All generated code is fully typed:

- Query options infer correct return types from the SDK
- Mutation inputs are typed to match SDK command inputs
- Query keys preserve the input types for cache matching
