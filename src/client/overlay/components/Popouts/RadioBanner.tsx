import { motion } from "framer-motion";
import { BORDER_DIM, SURFACE_DEEP } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";

type RadioEvent = Extract<GraphicEvent, { kind: "radio" }>;

const RADIO_ORANGE = "#FF8800";

export function RadioBanner({
	event,
	drivers,
}: {
	event: RadioEvent;
	drivers: Driver[];
}) {
	const driver = drivers.find((d) => d.code === event.driver);
	let i = 1;

	return (
		<>
			<div
				style={{
					padding: "6px 12px",
					background: SURFACE_DEEP,
					borderBottom: `1px solid rgba(255,136,0,0.20)`,
					display: "flex",
					alignItems: "center",
					gap: 10,
				}}
			>
				{driver && (
					<>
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
								fontSize: 12,
							}}
						>
							{driver.code}
						</span>
					</>
				)}
				<span
					style={{
						fontWeight: 800,
						color: RADIO_ORANGE,
						fontSize: 9,
						letterSpacing: "0.22em",
						textTransform: "uppercase",
						flex: 1,
						textAlign: "center",
					}}
				>
					TEAM RADIO
				</span>
				<motion.div
					style={{ display: "flex", alignItems: "center", gap: 2 }}
					animate={{ opacity: [1, 0.3, 1] }}
					transition={{ duration: 0.6, repeat: Infinity }}
				>
					{([3, 5, 3, 6, 4] as const).map((h) => (
						<div
							key={`bar-${i++}-${h}`}
							style={{
								width: 2,
								height: h,
								background: RADIO_ORANGE,
								borderRadius: 1,
							}}
						/>
					))}
				</motion.div>
			</div>
			{event.text && (
				<div
					style={{
						padding: "7px 12px",
						background: SURFACE_DEEP,
						fontSize: 11,
						color: "rgba(255,255,255,0.65)",
						letterSpacing: "0.02em",
						borderTop: `1px solid ${BORDER_DIM}`,
					}}
				>
					{event.text}
				</div>
			)}
		</>
	);
}
