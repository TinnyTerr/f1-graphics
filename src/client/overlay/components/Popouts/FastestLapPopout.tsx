import {
	BORDER_DIM,
	FASTEST_GRAD,
	PURPLE,
	TEXT_DIM,
} from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";
import { AccentStrip, ColourPill, HeaderBar, HeaderLabel } from "../primitives";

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
			{/* Header */}
			<AccentStrip colour={PURPLE} />
			<HeaderBar style={{ padding: "8px 14px" }}>
				<span style={{ fontSize: 14, lineHeight: 1 }}>⚡</span>
				<HeaderLabel colour={PURPLE}>FASTEST LAP</HeaderLabel>
			</HeaderBar>

			{/* Body */}
			<div
				style={{
					padding: "12px 14px 12px 8px",
					background: FASTEST_GRAD,
					display: "flex",
					flexDirection: "column",
					gap: 8,
				}}
			>
				{driver && (
					<div
						style={{
							display: "flex",
							alignItems: "stretch",
							gap: 10,
						}}
					>
						<ColourPill
							colour={driver.teamColour}
							inset={0}
							width={4}
						/>
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 2,
							}}
						>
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
				)}

				{/* Time row */}
				<div
					style={{
						display: "flex",
						alignItems: "baseline",
						gap: 12,
						borderTop: `1px solid ${BORDER_DIM}`,
						paddingTop: 8,
						paddingLeft: 6,
					}}
				>
					<span
						style={{
							fontWeight: 800,
							color: PURPLE,
							fontSize: 34,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
							lineHeight: 1,
						}}
					>
						{event.time}
					</span>
					{event.prev && (
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 2,
							}}
						>
							<span
								style={{
									fontSize: 9,
									color: TEXT_DIM,
									letterSpacing: "0.1em",
									textTransform: "uppercase",
								}}
							>
								PREV
							</span>
							<span
								style={{
									fontSize: 14,
									color: TEXT_DIM,
									fontVariantNumeric: "tabular-nums",
									letterSpacing: "0.02em",
								}}
							>
								{event.prev}
							</span>
						</div>
					)}
				</div>
			</div>
		</>
	);
}
