import { BORDER_DIM, F1_RED, SURFACE_DEEP } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type OvertakeEvent = Extract<GraphicEvent, { kind: "overtake" }>;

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

export function OvertakePopout({
	event,
	drivers,
}: {
	event: OvertakeEvent;
	drivers: Driver[];
}) {
	const gainer = drivers.find((d) => d.code === event.driver);
	const overtaken = event.overtaken
		? drivers.find((d) => d.code === event.overtaken)
		: undefined;

	return (
		<>
			<div
				style={{
					padding: "6px 12px",
					background: F1_RED,
					fontSize: 9,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				OVERTAKE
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
				<DriverLine driver={gainer} />
				{overtaken && <DriverLine driver={overtaken} />}
				{event.turn && (
					<div
						style={{
							fontSize: 9,
							color: "rgba(255,255,255,0.35)",
							marginTop: 2,
							letterSpacing: "0.06em",
						}}
					>
						{event.turn}
					</div>
				)}
			</div>
		</>
	);
}
