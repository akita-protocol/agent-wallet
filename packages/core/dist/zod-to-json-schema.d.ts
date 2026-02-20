import { z } from 'zod';
/**
 * Convert a Zod schema to a JSON Schema object compatible with MCP tool registration.
 * Handles the common Zod types used in our action providers.
 */
export declare function zodToJsonSchema(schema: z.ZodTypeAny): Record<string, unknown>;
//# sourceMappingURL=zod-to-json-schema.d.ts.map