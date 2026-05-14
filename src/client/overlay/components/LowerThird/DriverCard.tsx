import { FASTEST_LAP_BG, PURPLE } from "../../../shared/colours";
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
				background: showFastest
					? FASTEST_LAP_BG
					: "rgba(10,10,10,0.97)",
				padding: "0 18px",
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				alignItems: mirrored ? "flex-end" : "flex-start",
				gap: 1,
				minWidth: 0,
			}}
		>
			<div
				style={{
					fontSize: 12,
					fontWeight: 500,
					color: "rgba(255,255,255,0.60)",
					lineHeight: 1,
					letterSpacing: "0.04em",
					textTransform: "uppercase",
				}}
			>
				{driver.firstName}
			</div>
			<div
				style={{
					fontSize: 26,
					fontWeight: 900,
					color: "#fff",
					lineHeight: 1.05,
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
					fontSize: 11,
					fontWeight: 600,
					color: showFastest ? PURPLE : driver.teamColour,
					letterSpacing: "0.06em",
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
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
			}}
		>
			<span
				style={{
					fontSize: 26,
					fontWeight: 900,
					color: "#fff",
					letterSpacing: "-0.02em",
					textShadow: "0 1px 4px rgba(0,0,0,0.3)",
				}}
			>
				P{driver.position}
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
				height: 72,
				display: "flex",
				overflow: "hidden",
				fontFamily: "Titillium Web, Arial, sans-serif",
				boxShadow: "0 8px 32px rgba(0,0,0,0.8)",
				border: "1px solid rgba(255,255,255,0.07)",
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
