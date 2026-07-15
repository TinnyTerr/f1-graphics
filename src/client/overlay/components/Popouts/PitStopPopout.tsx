import {
	BORDER_DIM,
	SURFACE_GRAD,
	TYRE_COLOUR,
	TYRE_FULL,
} from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type PitOutEvent = Extract<GraphicEvent, { kind: "pit_out" }>;
type PitInEvent = Extract<GraphicEvent, { kind: "pit_in" }>;

const HEADER_BG = "linear-gradient(135deg, #3C3E50 0%, #282A3A 100%)";
const PIT_AMBER = "#FF9500";

function DriverLine({ driver }: { driver: Driver | undefined }) {
	if (!driver) return null;
	return (
		<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
			<div
				style={{
					width: 5,
					height: 36,
					background: driver.teamColour,
					flexShrink: 0,
					borderRadius: 2,
				}}
			/>
			<div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
				<span
					style={{
						fontWeight: 900,
						color: "#fff",
						fontSize: 22,
						letterSpacing: "0.02em",
						lineHeight: 1,
					}}
				>
					{driver.code}
				</span>
				<span
					style={{
						fontSize: 10,
						color: "#79797B",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
					}}
				>
					P{driver.position} · {driver.teamName}
				</span>
			</div>
		</div>
	);
}

function TyreCircle({ compound }: { compound: string }) {
	const col = TYRE_COLOUR[compound as keyof typeof TYRE_COLOUR] ?? "#888";
	const letter = compound[0]?.toUpperCase() ?? "?";
	return (
		<div
			style={{
				width: 52,
				height: 52,
				borderRadius: "50%",
				border: `3px solid ${col}`,
				background: "#070709",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
			}}
		>
			<span
				style={{
					fontSize: 20,
					fontWeight: 900,
					color: col,
					lineHeight: 1,
				}}
			>
				{letter}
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
					padding: "8px 14px",
					background: HEADER_BG,
					display: "flex",
					alignItems: "center",
					gap: 10,
				}}
			>
				<div
					style={{
						width: 8,
						height: 8,
						borderRadius: "50%",
						background: PIT_AMBER,
					}}
				/>
				<span
					style={{
						fontSize: 11,
						fontWeight: 800,
						color: PIT_AMBER,
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					PIT STOP
				</span>
				<span
					style={{
						marginLeft: "auto",
						fontSize: 10,
						color: "#6D6D6F",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
					}}
				>
					IN LAP
				</span>
			</div>
			<div
				style={{
					padding: "12px 14px",
					background: SURFACE_GRAD,
					display: "flex",
					alignItems: "center",
					gap: 12,
					borderTop: `1px solid ${BORDER_DIM}`,
				}}
			>
				<DriverLine driver={driver} />
				<div
					style={{
						marginLeft: "auto",
						display: "flex",
						flexDirection: "column",
						alignItems: "flex-end",
						gap: 4,
					}}
				>
					<span
						style={{
							fontSize: 11,
							color: PIT_AMBER,
							fontWeight: 700,
							letterSpacing: "0.08em",
						}}
					>
						PITTING…
					</span>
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
	const tyreName =
		TYRE_FULL[event.tyre as keyof typeof TYRE_FULL] ??
		event.tyre.toUpperCase();
	const tyreCol =
		TYRE_COLOUR[event.tyre as keyof typeof TYRE_COLOUR] ?? "#888";

	return (
		<>
			<div
				style={{
					padding: "8px 14px",
					background: HEADER_BG,
					display: "flex",
					alignItems: "center",
					gap: 10,
				}}
			>
				<div
					style={{
						width: 8,
						height: 8,
						borderRadius: "50%",
						background: PIT_AMBER,
					}}
				/>
				<span
					style={{
						fontSize: 11,
						fontWeight: 800,
						color: PIT_AMBER,
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					PIT STOP
				</span>
				<span
					style={{
						marginLeft: "auto",
						fontSize: 10,
						color: "#6D6D6F",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
					}}
				>
					OUT LAP
				</span>
			</div>
			<div
				style={{
					padding: "12px 14px",
					background: SURFACE_GRAD,
					display: "flex",
					alignItems: "center",
					gap: 14,
					borderTop: `1px solid ${BORDER_DIM}`,
				}}
			>
				<DriverLine driver={driver} />

				<div
					style={{
						marginLeft: "auto",
						display: "flex",
						flexDirection: "column",
						alignItems: "flex-end",
						gap: 6,
					}}
				>
					{/* Stop time — prominent */}
					<span
						style={{
							fontWeight: 900,
							color: "#fff",
							fontSize: 28,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
							lineHeight: 1,
						}}
					>
						{event.stopTime}
					</span>

					{/* Tyre row */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 8,
						}}
					>
						<TyreCircle compound={event.tyre} />
						<span
							style={{
								fontSize: 14,
								fontWeight: 800,
								color: tyreCol,
								letterSpacing: "0.06em",
							}}
						>
							{tyreName}
						</span>
					</div>
				</div>
			</div>
		</>
	);
}
