import { Logger } from "tslog";

const NAMED_LEVELS: Record<string, number> = {
	silly: 0,
	trace: 1,
	debug: 2,
	info: 3,
	warn: 4,
	error: 5,
	fatal: 6,
};

function parseLogLevel(raw: string | undefined): number {
	if (!raw) return process.env.NODE_ENV === "production" ? 3 : 0;
	const named = NAMED_LEVELS[raw.toLowerCase()];
	if (named !== undefined) return named;
	const n = Number(raw);
	return Number.isFinite(n) ? n : 0;
}

export const log = new Logger({
	name: "F1Graphics",
	type: process.env.LOG_FORMAT === "json" ? "json" : "pretty",
	minLevel: parseLogLevel(process.env.LOG_LEVEL),
});
