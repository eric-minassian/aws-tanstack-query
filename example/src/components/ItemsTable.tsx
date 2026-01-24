import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useScanTable, usePutItem, useDeleteItem } from '../hooks.js';
import { dynamoDBKeys } from '../generated/dynamodb/index.js';

interface ItemsTableProps {
  tableName: string;
}

export function ItemsTable({ tableName }: ItemsTableProps) {
  const queryClient = useQueryClient();
  const [newItemId, setNewItemId] = useState('');

  // Infinite query for scanning all items
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
  } = useScanTable(tableName);

  // Mutations with automatic invalidation
  const putItem = usePutItem();
  const deleteItem = useDeleteItem();

  if (isLoading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  // Flatten pages into items
  const items = data?.pages.flatMap((page) => page.Items ?? []) ?? [];

  const handleAddItem = async () => {
    if (!newItemId.trim()) return;

    await putItem.mutateAsync({
      TableName: tableName,
      Item: {
        id: { S: newItemId },
        createdAt: { S: new Date().toISOString() },
      },
    });

    setNewItemId('');
    // Note: Invalidation happens automatically in onSuccess
  };

  const handleDeleteItem = async (itemId: string) => {
    await deleteItem.mutateAsync({
      TableName: tableName,
      Key: {
        id: { S: itemId },
      },
    });
    // Note: Invalidation happens automatically in onSuccess
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: dynamoDBKeys.scan() });
  };

  return (
    <div>
      <h2>Items in {tableName}</h2>

      {/* Add new item */}
      <div style={{ marginBottom: '1rem' }}>
        <input
          type="text"
          value={newItemId}
          onChange={(e) => setNewItemId(e.target.value)}
          placeholder="Enter item ID"
        />
        <button onClick={handleAddItem} disabled={putItem.isPending}>
          {putItem.isPending ? 'Adding...' : 'Add Item'}
        </button>
        <button onClick={handleRefresh}>Refresh</button>
      </div>

      {/* Items list */}
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Created At</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id?.S}>
              <td>{item.id?.S}</td>
              <td>{item.createdAt?.S}</td>
              <td>
                <button
                  onClick={() => handleDeleteItem(item.id?.S ?? '')}
                  disabled={deleteItem.isPending}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Load more */}
      {hasNextPage && (
        <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? 'Loading more...' : 'Load More'}
        </button>
      )}
    </div>
  );
}
