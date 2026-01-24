/**
 * Converts a PascalCase string to camelCase.
 * @example toCamelCase("ServiceName") // "serviceName"
 */
export function toCamelCase(str: string): string {
  return str.charAt(0).toLowerCase() + str.slice(1);
}
