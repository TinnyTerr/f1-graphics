import type { Penalty } from "../../../shared/types";

export function PenaltyBadge({ penalty }: { penalty: Penalty }) {
	if (!penalty.active) return null;
	return (
		<div
			style={{
				position: "absolute",
				top: 0,
				right: -52,
				bottom: 0,
				background: "#CC0000",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				padding: "0 8px",
				fontSize: 10,
				fontWeight: 800,
				color: "#fff",
				letterSpacing: "0.06em",
				whiteSpace: "nowrap",
				zIndex: 10,
			}}
		>
			{penalty.type}
		</div>
	);
}
