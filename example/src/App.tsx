import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ItemsTable } from './components/ItemsTable.js';

// Create a query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div style={{ padding: '2rem' }}>
        <h1>DynamoDB + TanStack Query Example</h1>
        <ItemsTable tableName="my-table" />
      </div>
    </QueryClientProvider>
  );
}
