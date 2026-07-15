import { motion } from "framer-motion";
import { BORDER_DIM, SURFACE_GRAD } from "../../../shared/colours";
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
			{/* Header */}
			<div
				style={{
					padding: "8px 14px",
					background: `linear-gradient(135deg, #321E00 0%, #1E1200 100%)`,
					borderBottom: "1px solid #653900",
					display: "flex",
					alignItems: "center",
					gap: 12,
				}}
			>
				{/* Animated audio bars */}
				<motion.div
					style={{ display: "flex", alignItems: "center", gap: 2 }}
					animate={{ opacity: [1, 0.4, 1] }}
					transition={{ duration: 0.7, repeat: Infinity }}
				>
					{([4, 7, 5, 9, 6, 4] as const).map((h) => (
						<div
							key={`bar-${i++}-${h}`}
							style={{
								width: 3,
								height: h,
								background: RADIO_ORANGE,
								borderRadius: 2,
							}}
						/>
					))}
				</motion.div>

				<span
					style={{
						fontSize: 11,
						fontWeight: 900,
						color: RADIO_ORANGE,
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					TEAM RADIO
				</span>

				{driver && (
					<div
						style={{
							marginLeft: "auto",
							display: "flex",
							alignItems: "center",
							gap: 8,
						}}
					>
						<div
							style={{
								width: 4,
								height: 20,
								background: driver.teamColour,
								flexShrink: 0,
								borderRadius: 2,
							}}
						/>
						<span
							style={{
								fontWeight: 900,
								color: "#fff",
								fontSize: 18,
								letterSpacing: "0.04em",
							}}
						>
							{driver.code}
						</span>
					</div>
				)}
			</div>

			{event.text && (
				<div
					style={{
						padding: "10px 14px",
						background: SURFACE_GRAD,
						fontSize: 14,
						color: "#C2C2C3",
						letterSpacing: "0.02em",
						lineHeight: 1.4,
						borderTop: `1px solid ${BORDER_DIM}`,
					}}
				>
					<span
						style={{
							color: RADIO_ORANGE,
							fontWeight: 700,
							marginRight: 6,
						}}
					>
						"
					</span>
					{event.text}
					<span
						style={{
							color: RADIO_ORANGE,
							fontWeight: 700,
							marginLeft: 4,
						}}
					>
						"
					</span>
				</div>
			)}
		</>
	);
}
