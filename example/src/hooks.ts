import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { dynamoDBClient } from './client.js';

// Import generated query options and helpers
import {
  // Query options
  getItemQueryOptions,
  describeTableQueryOptions,
  // Infinite query options
  scanInfiniteQueryOptions,
  queryInfiniteQueryOptions,
  // Mutation options
  putItemMutationOptions,
  deleteItemMutationOptions,
  // Query keys for manual invalidation
  dynamoDBKeys,
  // Factory function
  createDynamoDBQueries,
} from './generated/dynamodb/index.js';

// =============================================================================
// Option 1: Use individual query/mutation options directly
// =============================================================================

export function useGetItem(tableName: string, key: Record<string, any>) {
  return useQuery(
    getItemQueryOptions({
      client: dynamoDBClient,
      input: {
        TableName: tableName,
        Key: key,
      },
    })
  );
}

export function useDescribeTable(tableName: string) {
  return useQuery(
    describeTableQueryOptions({
      client: dynamoDBClient,
      input: {
        TableName: tableName,
      },
    })
  );
}

export function useScanTable(tableName: string) {
  return useInfiniteQuery(
    scanInfiniteQueryOptions({
      client: dynamoDBClient,
      input: {
        TableName: tableName,
      },
    })
  );
}

export function useQueryTable(tableName: string, keyCondition: string) {
  return useInfiniteQuery(
    queryInfiniteQueryOptions({
      client: dynamoDBClient,
      input: {
        TableName: tableName,
        KeyConditionExpression: keyCondition,
      },
    })
  );
}

// =============================================================================
// Option 2: Use mutations with invalidation via query keys
// =============================================================================

export function usePutItem() {
  const queryClient = useQueryClient();

  return useMutation({
    ...putItemMutationOptions({ client: dynamoDBClient }),
    onSuccess: (_data, variables) => {
      // Use query keys directly for invalidation
      // For getItem, we need to construct the key from the PutItem input
      if (variables.Item && variables.TableName) {
        queryClient.invalidateQueries({
          queryKey: dynamoDBKeys.getItem({ TableName: variables.TableName, Key: variables.Item }),
        });
      }
      // Invalidate all query/scan for the table
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.query() });
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.scan() });
    },
  });
}

export function useDeleteItem() {
  const queryClient = useQueryClient();

  return useMutation({
    ...deleteItemMutationOptions({ client: dynamoDBClient }),
    onSuccess: (_data, variables) => {
      // Use query keys directly for invalidation
      queryClient.invalidateQueries({
        queryKey: dynamoDBKeys.getItem({ TableName: variables.TableName!, Key: variables.Key! }),
      });
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.query() });
      queryClient.invalidateQueries({ queryKey: dynamoDBKeys.scan() });
    },
  });
}

// =============================================================================
// Option 3: Use the factory function for a cleaner API
// =============================================================================

// Create a queries object bound to your client
const dynamoQueries = createDynamoDBQueries(dynamoDBClient);

export function useGetItemWithFactory(tableName: string, key: Record<string, any>) {
  return useQuery(
    dynamoQueries.getItem({
      TableName: tableName,
      Key: key,
    })
  );
}

export function useScanWithFactory(tableName: string) {
  return useInfiniteQuery(
    dynamoQueries.scan({
      TableName: tableName,
    })
  );
}

