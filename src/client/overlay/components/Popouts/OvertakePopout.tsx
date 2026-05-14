import type { Driver, GraphicEvent } from "../../../shared/types";

type OvertakeEvent = Extract<GraphicEvent, { kind: "overtake" }>;

function DriverLine({ driver }: { driver: Driver | undefined }) {
	if (!driver) return null;
	return (
		<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
			<div
				style={{
					width: 3,
					height: 14,
					background: driver.teamColour,
					flexShrink: 0,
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
					padding: "5px 12px",
					background: "#E8002D",
					fontSize: 10,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.14em",
				}}
			>
				OVERTAKE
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
				<DriverLine driver={gainer} />
				{overtaken && <DriverLine driver={overtaken} />}
				{event.turn && (
					<div style={{ fontSize: 10, color: "#555", marginTop: 2 }}>
						{event.turn}
					</div>
				)}
			</div>
		</>
	);
}
