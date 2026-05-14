import { TYRE_COLOUR, TYRE_FULL } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type PitOutEvent = Extract<GraphicEvent, { kind: "pit_out" }>;
type PitInEvent = Extract<GraphicEvent, { kind: "pit_in" }>;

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
					padding: "5px 12px",
					background: "#555",
					fontSize: 10,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.14em",
				}}
			>
				PIT STOP
			</div>
			<div
				style={{
					padding: "8px 12px",
					background: "rgba(12,12,12,0.97)",
					display: "flex",
					flexDirection: "column",
					gap: 4,
				}}
			>
				{driver && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 6,
						}}
					>
						<div
							style={{
								width: 3,
								height: 14,
								background: driver.teamColour,
								flexShrink: 0,
							}}
						/>
						<span
							style={{
								fontWeight: 700,
								color: "#fff",
								fontSize: 13,
							}}
						>
							P{driver.position} {driver.code}
						</span>
					</div>
				)}
				<div style={{ fontSize: 10, color: "#888" }}>Pitting…</div>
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
					padding: "5px 12px",
					background: "#555",
					fontSize: 10,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.14em",
				}}
			>
				PIT STOP
			</div>
			<div
				style={{
					padding: "8px 12px",
					background: "rgba(12,12,12,0.97)",
					display: "flex",
					flexDirection: "column",
					gap: 4,
				}}
			>
				{driver && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 6,
						}}
					>
						<div
							style={{
								width: 3,
								height: 14,
								background: driver.teamColour,
								flexShrink: 0,
							}}
						/>
						<span
							style={{
								fontWeight: 700,
								color: "#fff",
								fontSize: 13,
							}}
						>
							P{driver.position} {driver.code}
						</span>
					</div>
				)}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 8,
						marginTop: 2,
					}}
				>
					<span
						style={{
							fontWeight: 700,
							color: tyreCol,
							fontSize: 12,
						}}
					>
						{tyreName}
					</span>
					<span style={{ fontSize: 10, color: "#888" }}>
						{event.isNew ? "NEW" : "USED"}
					</span>
					<span
						style={{
							marginLeft: "auto",
							fontWeight: 700,
							color: "#fff",
							fontSize: 14,
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{event.stopTime}
					</span>
				</div>
			</div>
		</>
	);
}
