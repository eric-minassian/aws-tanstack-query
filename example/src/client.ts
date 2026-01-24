import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

// Create the DynamoDB client
export const dynamoDBClient = new DynamoDBClient({
  region: 'us-east-1',
  // For local development with DynamoDB Local:
  // endpoint: 'http://localhost:8000',
});
