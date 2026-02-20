import { z } from 'zod';
/**
 * Convert a Zod schema to a JSON Schema object compatible with MCP tool registration.
 * Handles the common Zod types used in our action providers.
 */
export function zodToJsonSchema(schema) {
    // ZodObject
    if (schema instanceof z.ZodObject) {
        const shape = schema.shape;
        const properties = {};
        const required = [];
        for (const [key, value] of Object.entries(shape)) {
            const fieldSchema = value;
            properties[key] = zodToJsonSchema(fieldSchema);
            if (!(fieldSchema instanceof z.ZodOptional) &&
                !(fieldSchema instanceof z.ZodDefault)) {
                required.push(key);
            }
        }
        return {
            type: 'object',
            properties,
            ...(required.length > 0 ? { required } : {}),
        };
    }
    // ZodString
    if (schema instanceof z.ZodString) {
        return {
            type: 'string',
            ...(schema.description ? { description: schema.description } : {}),
        };
    }
    // ZodNumber
    if (schema instanceof z.ZodNumber) {
        return {
            type: 'number',
            ...(schema.description ? { description: schema.description } : {}),
        };
    }
    // ZodBigInt
    if (schema instanceof z.ZodBigInt) {
        return {
            type: 'string',
            description: (schema.description || '') + ' (numeric string, will be converted to bigint)',
        };
    }
    // ZodBoolean
    if (schema instanceof z.ZodBoolean) {
        return {
            type: 'boolean',
            ...(schema.description ? { description: schema.description } : {}),
        };
    }
    // ZodArray
    if (schema instanceof z.ZodArray) {
        return {
            type: 'array',
            items: zodToJsonSchema(schema.element),
            ...(schema.description ? { description: schema.description } : {}),
        };
    }
    // ZodDefault - unwrap to inner type and add default value
    if (schema instanceof z.ZodDefault) {
        const inner = zodToJsonSchema(schema._def.innerType);
        const defaultVal = schema._def.defaultValue();
        return {
            ...inner,
            default: typeof defaultVal === 'bigint' ? defaultVal.toString() : defaultVal,
        };
    }
    // ZodOptional - unwrap to inner type
    if (schema instanceof z.ZodOptional) {
        return zodToJsonSchema(schema.unwrap());
    }
    // ZodEffects (e.g. z.coerce.bigint())
    if (schema instanceof z.ZodEffects) {
        const inner = zodToJsonSchema(schema.innerType());
        return {
            ...inner,
            ...(schema.description ? { description: schema.description } : {}),
        };
    }
    // ZodPipeline (z.coerce uses pipelines in newer Zod)
    if (schema instanceof z.ZodPipeline) {
        return zodToJsonSchema(schema._def.in);
    }
    // Fallback
    return {};
}
//# sourceMappingURL=zod-to-json-schema.js.map