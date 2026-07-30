/**
 * Compile-time drift guards. The hand-written interfaces in
 * `src/client/shared/types.ts` stay canonical; the zod schemas next to this
 * file are checked against them with `Assert<Exact<…>>`, so adding a field to
 * one and not the other is a type error rather than a silently wrong schema
 * served from the schema endpoints.
 */

/** true only when A and B are mutually assignable. */
export type Exact<A, B> = [A] extends [B]
	? [B] extends [A]
		? true
		: false
	: false;

/** Fails to compile unless T is exactly `true`. */
export type Assert<T extends true> = T;
