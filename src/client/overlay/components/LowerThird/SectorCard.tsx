import { BORDER_DIM, SECTOR_COLOUR, TEXT_DIM } from "../../../shared/colours";
import type { Driver, SectorTime } from "../../../shared/types";
import { ColourPill, Panel, PositionChip } from "../primitives";

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 320;
const SECTOR_PANEL_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	return (
		<div
			style={{
				width: DRIVER_WIDTH,
				flexShrink: 0,
				display: "flex",
				alignItems: "stretch",
				gap: 10,
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<ColourPill colour={driver.teamColour} width={5} inset={8} />

			<div
				style={{
					display: "flex",
					alignItems: "center",
					flexShrink: 0,
				}}
			>
				<PositionChip position={driver.position} size={32} />
			</div>

			<div
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 3,
					minWidth: 0,
				}}
			>
				<span
					style={{
						fontSize: 9,
						fontWeight: 600,
						color: TEXT_DIM,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 23,
						fontWeight: 800,
						color: "#fff",
						lineHeight: 1,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
						maxWidth: "100%",
					}}
				>
					{driver.lastName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 9,
						fontWeight: 700,
						color: TEXT_DIM,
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
	single,
}: {
	label: string;
	left: SectorTime | undefined;
	right: SectorTime | undefined;
	single: boolean;
}) {
	const leftCol = left ? SECTOR_COLOUR[left.status] : "#3C3C3F";
	const rightCol = right ? SECTOR_COLOUR[right.status] : "#3C3C3F";

	return (
		<div
			style={{
				flex: 1,
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 6,
			}}
		>
			<span
				style={{
					fontSize: 8,
					fontWeight: 800,
					color: TEXT_DIM,
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				{label}
			</span>
			<span
				style={{
					fontSize: 18,
					fontWeight: 800,
					color: leftCol,
					fontVariantNumeric: "tabular-nums",
					letterSpacing: "0.02em",
					lineHeight: 1,
				}}
			>
				{left?.time ?? "—"}
			</span>
			{!single && (
				<>
					<div
						style={{
							width: "60%",
							height: 1,
							background: BORDER_DIM,
						}}
					/>
					<span
						style={{
							fontSize: 18,
							fontWeight: 800,
							color: rightCol,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
							lineHeight: 1,
						}}
					>
						{right?.time ?? "—"}
					</span>
				</>
			)}
		</div>
	);
}

export function SectorCard({ left, right }: { left: Driver; right?: Driver }) {
	const single = !right;
	return (
		<Panel
			style={{
				width: single ? DRIVER_WIDTH + SECTOR_PANEL_WIDTH : CARD_WIDTH,
				display: "flex",
				alignItems: "stretch",
			}}
		>
			<DriverBlock driver={left} mirrored={false} />

			{/* Sector comparison panel */}
			<div
				style={{
					width: SECTOR_PANEL_WIDTH,
					display: "flex",
					flexDirection: "column",
					alignItems: "stretch",
					justifyContent: "center",
					borderLeft: `1px solid ${BORDER_DIM}`,
					borderRight: single ? undefined : `1px solid ${BORDER_DIM}`,
					padding: "12px 8px",
				}}
			>
				<div style={{ display: "flex", alignItems: "center" }}>
					<SectorCol
						label="S1"
						left={left.sectors[0]}
						right={right?.sectors[0]}
						single={single}
					/>
					<div
						style={{
							width: 1,
							alignSelf: "stretch",
							background: BORDER_DIM,
						}}
					/>
					<SectorCol
						label="S2"
						left={left.sectors[1]}
						right={right?.sectors[1]}
						single={single}
					/>
					<div
						style={{
							width: 1,
							alignSelf: "stretch",
							background: BORDER_DIM,
						}}
					/>
					<SectorCol
						label="S3"
						left={left.sectors[2]}
						right={right?.sectors[2]}
						single={single}
					/>
				</div>
			</div>

			{right && <DriverBlock driver={right} mirrored={true} />}
		</Panel>
	);
}
