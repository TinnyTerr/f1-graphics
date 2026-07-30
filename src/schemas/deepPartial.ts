/**
 * Recursive "everything optional, nothing rejected for being unknown" variant
 * of an object schema — zod 4 dropped `.deepPartial()`.
 *
 * Two deliberate properties:
 *
 * - Every object becomes a *loose* object, so unknown keys pass through instead
 *   of being stripped. Legacy replay files and persisted state carry fields the
 *   current schema no longer knows about, and the migrations
 *   (`src/server/state/migrate.ts`) read exactly those keys.
 * - Array *elements* are deep-partialled too. A patch replaces an array
 *   wholesale, but replay playback merges recorded `drivers` entries into the
 *   live driver of the same code, so entries carrying only a few fields are
 *   legitimate.
 */

import { z } from "zod";

function deepPartialValue(schema: z.ZodType): z.ZodType {
	if (schema instanceof z.ZodOptional)
		return deepPartialValue(schema.unwrap() as z.ZodType).optional();
	if (schema instanceof z.ZodNullable)
		return deepPartialValue(schema.unwrap() as z.ZodType).nullable();
	if (schema instanceof z.ZodDefault)
		return deepPartialValue(schema.unwrap() as z.ZodType);
	if (schema instanceof z.ZodObject) return deepPartialObject(schema);
	if (schema instanceof z.ZodArray)
		return z.array(deepPartialValue(schema.element as z.ZodType));
	if (schema instanceof z.ZodRecord)
		return z.record(
			schema.keyType as z.core.$ZodRecordKey,
			deepPartialValue(schema.valueType as z.ZodType),
		);
	if (schema instanceof z.ZodUnion)
		return z.union(
			(schema.options as z.ZodType[]).map((o) => deepPartialValue(o)),
		);
	return schema;
}

export function deepPartialObject(schema: z.ZodObject): z.ZodObject {
	const shape: Record<string, z.ZodType> = {};
	for (const [key, value] of Object.entries(schema.shape))
		shape[key] = deepPartialValue(value as z.ZodType).optional();
	return z.looseObject(shape);
}
