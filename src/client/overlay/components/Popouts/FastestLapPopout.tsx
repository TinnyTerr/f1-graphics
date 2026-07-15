import {
	BORDER_DIM,
	FASTEST_GRAD,
	PURPLE,
	SURFACE_GRAD,
} from "../../../shared/colours";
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
			{/* Header */}
			<div
				style={{
					padding: "8px 14px",
					background: `linear-gradient(135deg, ${PURPLE} 0%, #500078 100%)`,
					display: "flex",
					alignItems: "center",
					gap: 10,
				}}
			>
				<span style={{ fontSize: 14, lineHeight: 1 }}>⚡</span>
				<span
					style={{
						fontSize: 11,
						fontWeight: 900,
						color: "#fff",
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					FASTEST LAP
				</span>
			</div>

			{/* Body */}
			<div
				style={{
					padding: "12px 14px",
					background: FASTEST_GRAD,
					display: "flex",
					flexDirection: "column",
					gap: 8,
					borderTop: "1px solid #470063",
				}}
			>
				{driver && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 10,
						}}
					>
						<div
							style={{
								width: 5,
								height: 36,
								background: driver.teamColour,
								flexShrink: 0,
								borderRadius: 2,
							}}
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
				)}

				{/* Time row */}
				<div
					style={{
						display: "flex",
						alignItems: "baseline",
						gap: 12,
						borderTop: "1px solid #340047",
						paddingTop: 8,
					}}
				>
					<span
						style={{
							fontWeight: 900,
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
									color: "#545457",
									letterSpacing: "0.1em",
									textTransform: "uppercase",
								}}
							>
								PREV
							</span>
							<span
								style={{
									fontSize: 14,
									color: "#6D6D6F",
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
