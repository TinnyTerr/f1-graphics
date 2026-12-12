import type { Penalty } from "../../../shared/types";

/**
 * Penalty chips on a tower row.
 *
 * These used to be absolutely positioned at `right: -52px`, i.e. outside the
 * tower panel — which clips its children — so an active penalty rendered
 * nothing at all. They now sit inside the row, abbreviated to fit beside the
 * gap: the tower is 280px wide and a penalty is a glance, not a sentence.
 */

const ABBREVIATIONS: [RegExp, string][] = [
	[/^drive[\s-]?through$/i, "DT"],
	[/^stop\s*\/?\s*go$/i, "S/G"],
	[/under investigation|investigat/i, "INV"],
	[/^grid/i, "GRID"],
	[/^black/i, "BLK"],
	[/^warning/i, "WARN"],
];

/** "5s" and "10s" pass straight through; longer prose gets initials. */
export function abbreviatePenalty(type: string): string {
	const t = type.trim();
	for (const [pattern, short] of ABBREVIATIONS)
		if (pattern.test(t)) return short;
	if (t.length <= 4) return t.toUpperCase();
	const words = t.split(/\s+/);
	if (words.length > 1)
		return words
			.map((w) => w[0] ?? "")
			.join("")
			.slice(0, 3)
			.toUpperCase();
	return t.slice(0, 3).toUpperCase();
}

const MAX_CHIPS = 2;

export function PenaltyBadge({ penalties }: { penalties: Penalty[] }) {
	const active = penalties.filter((p) => p.active);
	if (active.length === 0) return null;

	const shown = active.slice(0, MAX_CHIPS);
	const overflow = active.length - shown.length;

	return (
		<span
			style={{
				display: "flex",
				alignItems: "center",
				gap: 3,
				flexShrink: 0,
				marginLeft: 4,
			}}
		>
			{shown.map((p, idx) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: identical penalties can stack
					key={`${p.type}-${idx}`}
					title={p.type}
					style={{
						display: "flex",
						alignItems: "center",
						height: 15,
						padding: "0 4px",
						borderRadius: 2,
						background: "#CC0000",
						color: "#fff",
						fontSize: 8,
						fontWeight: 800,
						lineHeight: 1,
						letterSpacing: "0.04em",
						whiteSpace: "nowrap",
					}}
				>
					{abbreviatePenalty(p.type)}
				</span>
			))}
			{overflow > 0 && (
				<span
					style={{
						color: "#CC0000",
						fontSize: 8,
						fontWeight: 800,
						lineHeight: 1,
					}}
				>
					+{overflow}
				</span>
			)}
		</span>
	);
}
