// For published package, use: import { SmithyTanStackQuery, generate } from 'smithy-tanstack-query';
// For local development, use relative import:
import { SmithyTanStackQuery, generate } from '../dist/index.js';

const dynamodb = new SmithyTanStackQuery({
  name: 'DynamoDB',
  client: '@aws-sdk/client-dynamodb',
  outDir: './src/generated/dynamodb',
  include: ['Get*', 'Put*', 'Delete*', 'Update*', 'Query', 'Scan', 'Describe*', 'List*'],
  exclude: ['*Backup*', '*Export*', '*Import*'],
  format: false
});

const s3 = new SmithyTanStackQuery({
  name: 'S3',
  client: '@aws-sdk/client-s3',
  outDir: './src/generated/s3',
  include: ['Get*', 'Put*', 'Delete*', 'List*', 'Head*', 'Copy*'],
  format: false
});

await generate([dynamodb, s3]);
