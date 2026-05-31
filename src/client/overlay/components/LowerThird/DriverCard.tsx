import {
	BORDER_DIM,
	FASTEST_LAP_BG,
	PURPLE,
	SURFACE_DEEP,
	TEXT_MID,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";

export function DriverCard({
	driver,
	mirrored = false,
}: {
	driver: Driver;
	mirrored?: boolean;
}) {
	const showFastest = driver.isFastestLap;

	const nameBlock = (
		<div
			style={{
				flex: 1,
				background: showFastest ? FASTEST_LAP_BG : SURFACE_DEEP,
				padding: "0 18px",
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				alignItems: mirrored ? "flex-end" : "flex-start",
				gap: 2,
				minWidth: 0,
				borderTop: `1px solid ${BORDER_DIM}`,
				borderBottom: `1px solid ${BORDER_DIM}`,
			}}
		>
			<div
				style={{
					fontSize: 11,
					fontWeight: 500,
					color: TEXT_MID,
					lineHeight: 1,
					letterSpacing: "0.05em",
					textTransform: "uppercase",
				}}
			>
				{driver.firstName}
			</div>
			<div
				style={{
					fontSize: 28,
					fontWeight: 900,
					color: "#fff",
					lineHeight: 1,
					letterSpacing: "0.01em",
					textTransform: "uppercase",
					whiteSpace: "nowrap",
					overflow: "hidden",
					textOverflow: "ellipsis",
				}}
			>
				{driver.lastName.toUpperCase()}
			</div>
			<div
				style={{
					fontSize: 10,
					fontWeight: 700,
					color: showFastest ? PURPLE : driver.teamColour,
					letterSpacing: "0.08em",
					textTransform: "uppercase",
					lineHeight: 1,
				}}
			>
				{driver.teamName.toUpperCase()}
			</div>
		</div>
	);

	const positionBadge = (
		<div
			style={{
				width: 72,
				background: driver.teamColour,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
				gap: 1,
			}}
		>
			<span
				style={{
					fontSize: 10,
					fontWeight: 700,
					color: "rgba(255,255,255,0.65)",
					letterSpacing: "0.14em",
					lineHeight: 1,
					textTransform: "uppercase",
				}}
			>
				POS
			</span>
			<span
				style={{
					fontSize: 28,
					fontWeight: 900,
					color: "#fff",
					letterSpacing: "-0.02em",
					lineHeight: 1,
					textShadow: "0 1px 6px rgba(0,0,0,0.4)",
				}}
			>
				{driver.position}
			</span>
		</div>
	);

	const fastestPip = showFastest ? (
		<div style={{ width: 5, background: PURPLE, flexShrink: 0 }} />
	) : null;

	return (
		<div
			style={{
				width: 580,
				height: 76,
				display: "flex",
				overflow: "hidden",
				fontFamily: "Titillium Web, Arial, sans-serif",
				boxShadow: "0 8px 32px rgba(0,0,0,0.85)",
				border: `1px solid ${BORDER_DIM}`,
			}}
		>
			{mirrored ? (
				<>
					{fastestPip}
					{nameBlock}
					{positionBadge}
				</>
			) : (
				<>
					{positionBadge}
					{nameBlock}
					{fastestPip}
				</>
			)}
		</div>
	);
}
