/**
 * One human-readable line per validation problem, for logs, 400 bodies and the
 * operator's replay-upload status line.
 *
 * Union issues are expanded: a replay `events[]` entry that matches no event
 * shape otherwise reports a bare "Invalid input", which tells an operator
 * nothing about which field of which event kind is wrong.
 */

import type { z } from "zod";

function describe(
	issue: z.core.$ZodIssue,
	prefix: readonly PropertyKey[],
): string[] {
	const path = [...prefix, ...issue.path];
	const at = path.join(".") || "(root)";
	if (issue.code === "invalid_union") {
		const nested = issue.errors.flatMap((group) =>
			group.flatMap((i) => describe(i, path)),
		);
		return nested.length > 0
			? [`${at}: matches no allowed shape (${nested.join(" | ")})`]
			: [`${at}: ${issue.message}`];
	}
	return [`${at}: ${issue.message}`];
}

export function formatIssues(error: z.ZodError): string[] {
	return error.issues.flatMap((i) => describe(i, []));
}
