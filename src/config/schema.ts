// Internal config type used by generator
export interface ClientConfig {
  input: string;
  output: string;
  serviceName?: string;
  include?: string[];
  exclude?: string[];
  generateMutations?: boolean;
  queryKeyPrefix?: string[];
  format?: boolean;
}
