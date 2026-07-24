import { FASTEST_GRAD, PURPLE, TEXT_DIM } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ColourPill, Panel, PositionChip } from "../primitives";

export function DriverCard({ driver }: { driver: Driver }) {
	const showFastest = driver.isFastestLap;
	const teamCol = driver.teamColour;

	return (
		<Panel
			style={{
				width: 300,
				height: 96,
				display: "flex",
				alignItems: "stretch",
				gap: 12,
				background: showFastest ? FASTEST_GRAD : undefined,
			}}
		>
			<ColourPill
				colour={showFastest ? PURPLE : teamCol}
				width={5}
				inset={8}
			/>

			<div
				style={{
					display: "flex",
					alignItems: "center",
					flexShrink: 0,
				}}
			>
				<PositionChip position={driver.position} size={36} />
			</div>

			{/* Name + team */}
			<div
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 3,
					minWidth: 0,
					paddingRight: 14,
				}}
			>
				<span
					style={{
						fontSize: 10,
						fontWeight: 600,
						color: showFastest ? PURPLE : TEXT_DIM,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 27,
						fontWeight: 800,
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
				</span>
				<span
					style={{
						fontSize: 10,
						fontWeight: 700,
						color: showFastest ? PURPLE : TEXT_DIM,
						letterSpacing: "0.14em",
						textTransform: "uppercase",
						lineHeight: 1,
						marginTop: 2,
					}}
				>
					{driver.teamName.toUpperCase()}
				</span>
			</div>
		</Panel>
	);
}
