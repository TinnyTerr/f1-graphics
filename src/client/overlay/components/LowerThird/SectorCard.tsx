import {
	FONT_BROADCAST,
	GREEN,
	PURPLE,
	RADIUS_OUTER,
	SHADOW_PANEL,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver, SectorTime } from "../../../shared/types";
import { PanelTexture } from "../PanelTexture";

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 320;
const SECTOR_PANEL_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

const STATUS_COLOUR: Record<SectorTime["status"], string> = {
	purple: PURPLE,
	green: GREEN,
	yellow: "#FFD700",
	white: "#fff",
	grey: "rgba(255,255,255,0.3)",
};

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	const teamCol = driver.teamColour;
	return (
		<div
			style={{
				width: DRIVER_WIDTH,
				flexShrink: 0,
				display: "flex",
				alignItems: "stretch",
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<div
				style={{
					width: 72,
					flexShrink: 0,
					background: teamCol,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<span
					style={{
						fontSize: 40,
						fontWeight: 900,
						color: "#fff",
						lineHeight: 1,
						letterSpacing: "-0.03em",
					}}
				>
					{driver.position}
				</span>
			</div>
			<div
				style={{
					flex: 1,
					background: SURFACE_GRAD,
					padding: "0 14px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 2,
					borderTop: `3px solid ${teamCol}`,
					minWidth: 0,
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				<span
					style={{
						fontSize: 9,
						fontWeight: 600,
						color: "rgba(255,255,255,0.45)",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 24,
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
				<span
					style={{
						fontSize: 9,
						fontWeight: 700,
						color: "rgba(255,255,255,0.38)",
						letterSpacing: "0.14em",
						textTransform: "uppercase",
						lineHeight: 1,
						marginTop: 2,
					}}
				>
					{driver.teamName.toUpperCase()}
				</span>
			</div>
		</div>
	);
}

function SectorCol({
	label,
	left,
	right,
}: {
	label: string;
	left: SectorTime | undefined;
	right: SectorTime | undefined;
}) {
	const leftCol = left ? STATUS_COLOUR[left.status] : "rgba(255,255,255,0.2)";
	const rightCol = right
		? STATUS_COLOUR[right.status]
		: "rgba(255,255,255,0.2)";

	return (
		<div
			style={{
				flex: 1,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: 6,
			}}
		>
			<span
				style={{
					fontSize: 8,
					fontWeight: 800,
					color: "rgba(255,255,255,0.3)",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				{label}
			</span>
			<span
				style={{
					fontSize: 18,
					fontWeight: 900,
					color: leftCol,
					fontVariantNumeric: "tabular-nums",
					letterSpacing: "0.02em",
					lineHeight: 1,
				}}
			>
				{left?.time ?? "—"}
			</span>
			<div
				style={{
					width: "60%",
					height: 1,
					background: "rgba(255,255,255,0.08)",
				}}
			/>
			<span
				style={{
					fontSize: 18,
					fontWeight: 900,
					color: rightCol,
					fontVariantNumeric: "tabular-nums",
					letterSpacing: "0.02em",
					lineHeight: 1,
				}}
			>
				{right?.time ?? "—"}
			</span>
		</div>
	);
}

export function SectorCard({ left, right }: { left: Driver; right: Driver }) {
	return (
		<div
			style={{
				width: CARD_WIDTH,
				display: "flex",
				alignItems: "stretch",
				fontFamily: FONT_BROADCAST,
				borderRadius: RADIUS_OUTER,
				overflow: "hidden",
				boxShadow: SHADOW_PANEL,
			}}
		>
			<DriverBlock driver={left} mirrored={false} />

			{/* Sector comparison panel */}
			<div
				style={{
					width: SECTOR_PANEL_WIDTH,
					background: SURFACE_GRAD,
					display: "flex",
					flexDirection: "column",
					alignItems: "stretch",
					justifyContent: "center",
					borderTop: "3px solid rgba(255,255,255,0.1)",
					padding: "12px 8px",
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				<div style={{ display: "flex", alignItems: "center" }}>
					<SectorCol
						label="S1"
						left={left.sectors[0]}
						right={right.sectors[0]}
					/>
					<div
						style={{
							width: 1,
							alignSelf: "stretch",
							background: "rgba(255,255,255,0.07)",
						}}
					/>
					<SectorCol
						label="S2"
						left={left.sectors[1]}
						right={right.sectors[1]}
					/>
					<div
						style={{
							width: 1,
							alignSelf: "stretch",
							background: "rgba(255,255,255,0.07)",
						}}
					/>
					<SectorCol
						label="S3"
						left={left.sectors[2]}
						right={right.sectors[2]}
					/>
				</div>
			</div>

			<DriverBlock driver={right} mirrored={true} />
		</div>
	);
}
