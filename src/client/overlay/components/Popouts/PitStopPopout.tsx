import {
	SURFACE_GRAD,
	TEXT_DIM,
	TYRE_COLOUR,
	TYRE_FULL,
} from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";
import { AccentStrip, ColourPill, HeaderBar, HeaderLabel } from "../primitives";

type PitOutEvent = Extract<GraphicEvent, { kind: "pit_out" }>;
type PitInEvent = Extract<GraphicEvent, { kind: "pit_in" }>;

const PIT_AMBER = "#FF9500";

function PitHeader({ subLabel }: { subLabel: string }) {
	return (
		<>
			<AccentStrip colour={PIT_AMBER} />
			<HeaderBar style={{ padding: "8px 14px" }}>
				<div
					style={{
						width: 8,
						height: 8,
						borderRadius: "50%",
						background: PIT_AMBER,
					}}
				/>
				<HeaderLabel colour={PIT_AMBER}>PIT STOP</HeaderLabel>
				<span
					style={{
						marginLeft: "auto",
						fontSize: 10,
						color: TEXT_DIM,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
					}}
				>
					{subLabel}
				</span>
			</HeaderBar>
		</>
	);
}

function DriverLine({ driver }: { driver: Driver | undefined }) {
	if (!driver) return null;
	return (
		<div style={{ display: "flex", alignItems: "stretch", gap: 10 }}>
			<ColourPill colour={driver.teamColour} inset={0} width={4} />
			<div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
				<span
					style={{
						fontWeight: 800,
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
						color: TEXT_DIM,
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
				background: "rgba(5, 5, 9, 0.5)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
			}}
		>
			<span
				style={{
					fontSize: 20,
					fontWeight: 800,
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
			<PitHeader subLabel="IN LAP" />
			<div
				style={{
					padding: "12px 14px",
					background: SURFACE_GRAD,
					display: "flex",
					alignItems: "center",
					gap: 12,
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
			<PitHeader subLabel="OUT LAP" />
			<div
				style={{
					padding: "12px 14px",
					background: SURFACE_GRAD,
					display: "flex",
					alignItems: "center",
					gap: 14,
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
							fontWeight: 800,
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
