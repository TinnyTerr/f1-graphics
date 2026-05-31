import {
	BORDER_DIM,
	SURFACE_DEEP,
	TYRE_COLOUR,
	TYRE_FULL,
} from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type PitOutEvent = Extract<GraphicEvent, { kind: "pit_out" }>;
type PitInEvent = Extract<GraphicEvent, { kind: "pit_in" }>;

const HEADER_BG = "rgba(80,80,90,1)";

function DriverLine({ driver }: { driver: Driver | undefined }) {
	if (!driver) return null;
	return (
		<div style={{ display: "flex", alignItems: "center", gap: 7 }}>
			<div
				style={{
					width: 4,
					height: 16,
					background: driver.teamColour,
					flexShrink: 0,
					borderRadius: 1,
				}}
			/>
			<span style={{ fontWeight: 700, color: "#fff", fontSize: 13 }}>
				P{driver.position} {driver.code}
			</span>
		</div>
	);
}

export function PitInPopout({
	event,
	drivers,
}: {
	event: PitInEvent;
	drivers: Driver[];
}) {
	const driver = drivers.find((d) => d.code === event.driver);
	return (
		<>
			<div
				style={{
					padding: "6px 12px",
					background: HEADER_BG,
					fontSize: 9,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				PIT STOP
			</div>
			<div
				style={{
					padding: "9px 12px",
					background: SURFACE_DEEP,
					display: "flex",
					flexDirection: "column",
					gap: 5,
					borderTop: `1px solid ${BORDER_DIM}`,
				}}
			>
				<DriverLine driver={driver} />
				<div
					style={{
						fontSize: 9,
						color: "rgba(255,255,255,0.4)",
						letterSpacing: "0.06em",
					}}
				>
					Pitting…
				</div>
			</div>
		</>
	);
}

export function PitOutPopout({
	event,
	drivers,
}: {
	event: PitOutEvent;
	drivers: Driver[];
}) {
	const driver = drivers.find((d) => d.code === event.driver);
	const tyreCol = TYRE_COLOUR[event.tyre] ?? "#888";
	const tyreName = TYRE_FULL[event.tyre] ?? event.tyre.toUpperCase();

	return (
		<>
			<div
				style={{
					padding: "6px 12px",
					background: HEADER_BG,
					fontSize: 9,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				PIT STOP
			</div>
			<div
				style={{
					padding: "9px 12px",
					background: SURFACE_DEEP,
					display: "flex",
					flexDirection: "column",
					gap: 6,
					borderTop: `1px solid ${BORDER_DIM}`,
				}}
			>
				<DriverLine driver={driver} />
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<span
						style={{
							fontWeight: 800,
							color: tyreCol,
							fontSize: 12,
							letterSpacing: "0.04em",
						}}
					>
						{tyreName}
					</span>
					<span
						style={{
							fontSize: 9,
							color: "rgba(255,255,255,0.4)",
							letterSpacing: "0.08em",
						}}
					>
						{event.isNew ? "NEW" : "USED"}
					</span>
					<span
						style={{
							marginLeft: "auto",
							fontWeight: 800,
							color: "#fff",
							fontSize: 15,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
						}}
					>
						{event.stopTime}
					</span>
				</div>
			</div>
		</>
	);
}
