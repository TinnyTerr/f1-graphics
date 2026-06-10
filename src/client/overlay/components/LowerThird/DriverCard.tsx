import {
	FASTEST_GRAD,
	FONT_BROADCAST,
	PURPLE,
	RADIUS_OUTER,
	SHADOW_PANEL,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { TYRE_COLOUR, TYRE_LABEL } from "../../../shared/colours";

export function DriverCard({
	driver,
	mirrored = false,
	rounded = true,
}: {
	driver: Driver;
	mirrored?: boolean;
	rounded?: boolean;
}) {
	const showFastest = driver.isFastestLap;
	const teamCol = driver.teamColour;

	const posBlock = (
		<div
			style={{
				width: 64,
				flexShrink: 0,
				background: teamCol,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 0,
				position: "relative",
			}}
		>
			<span
				style={{
					fontSize: 36,
					fontWeight: 900,
					color: "#fff",
					lineHeight: 1,
					letterSpacing: "-0.03em",
					textShadow: "0 2px 8px rgba(0,0,0,0.35)",
				}}
			>
				{driver.position}
			</span>
		</div>
	);

	const nameBlock = (
		<div
			style={{
				flex: 1,
				background: showFastest ? FASTEST_GRAD : SURFACE_GRAD,
				padding: "0 16px",
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				alignItems: mirrored ? "flex-end" : "flex-start",
				gap: 3,
				minWidth: 0,
				borderTop: `2px solid ${showFastest ? PURPLE : teamCol}`,
			}}
		>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 1,
				}}
			>
				<span
					style={{
						fontSize: 10,
						fontWeight: 600,
						color: showFastest ? PURPLE : "rgba(255,255,255,0.5)",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 26,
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
				</span>
			</div>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					flexDirection: mirrored ? "row-reverse" : "row",
				}}
			>
				<span
					style={{
						fontSize: 9,
						fontWeight: 700,
						color: showFastest ? PURPLE : "rgba(255,255,255,0.4)",
						letterSpacing: "0.12em",
						textTransform: "uppercase",
					}}
				>
					{driver.teamName.toUpperCase()}
				</span>
				{driver.tyre && (
					<span
						style={{
							fontSize: 9,
							fontWeight: 800,
							color: TYRE_COLOUR[driver.tyre],
							letterSpacing: "0.06em",
						}}
					>
						{TYRE_LABEL[driver.tyre]}
					</span>
				)}
			</div>
		</div>
	);

	return (
		<div
			style={{
				width: 320,
				height: 80,
				display: "flex",
				overflow: "hidden",
				borderRadius: rounded ? RADIUS_OUTER : 0,
				fontFamily: FONT_BROADCAST,
				boxShadow: rounded ? SHADOW_PANEL : "none",
			}}
		>
			{mirrored ? (
				<>
					{nameBlock}
					{posBlock}
				</>
			) : (
				<>
					{posBlock}
					{nameBlock}
				</>
			)}
		</div>
	);
}
