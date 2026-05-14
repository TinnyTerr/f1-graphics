import { PURPLE } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type FLEvent = Extract<GraphicEvent, { kind: "fastest_lap" }>;

export function FastestLapPopout({
	event,
	drivers,
}: {
	event: FLEvent;
	drivers: Driver[];
}) {
	const driver = drivers.find((d) => d.code === event.driver);
	return (
		<>
			<div
				style={{
					padding: "5px 12px",
					background: PURPLE,
					fontSize: 10,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.14em",
				}}
			>
				FASTEST LAP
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
					style={{ display: "flex", alignItems: "baseline", gap: 8 }}
				>
					<span
						style={{
							fontWeight: 800,
							color: PURPLE,
							fontSize: 18,
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{event.time}
					</span>
					{event.prev && (
						<span style={{ fontSize: 10, color: "#555" }}>
							Prev: {event.prev}
						</span>
					)}
				</div>
			</div>
		</>
	);
}
