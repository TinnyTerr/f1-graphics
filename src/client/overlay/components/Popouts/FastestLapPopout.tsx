import { BORDER_DIM, PURPLE, SURFACE_GRAD } from "../../../shared/colours";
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
					padding: "6px 12px",
					background: PURPLE,
					fontSize: 9,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
				}}
			>
				FASTEST LAP
			</div>
			<div
				style={{
					padding: "9px 12px",
					background: SURFACE_GRAD,
					display: "flex",
					flexDirection: "column",
					gap: 5,
					borderTop: `1px solid ${BORDER_DIM}`,
				}}
			>
				{driver && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 7,
						}}
					>
						<div
							style={{
								width: 4,
								height: 16,
								background: driver.teamColour,
								flexShrink: 0,
								borderRadius: 1,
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
							fontSize: 20,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
						}}
					>
						{event.time}
					</span>
					{event.prev && (
						<span
							style={{
								fontSize: 10,
								color: "rgba(255,255,255,0.3)",
								letterSpacing: "0.04em",
							}}
						>
							prev {event.prev}
						</span>
					)}
				</div>
			</div>
		</>
	);
}
