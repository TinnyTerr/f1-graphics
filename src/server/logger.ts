import { Logger } from "tslog";

export const log = new Logger({
	name: "F1Graphics",
	type: process.env.LOG_FORMAT === "json" ? "json" : "pretty",
	minLevel: process.env.LOG_LEVEL
		? Number(process.env.LOG_LEVEL)
		: process.env.NODE_ENV === "production"
			? 3
			: 0,
});
