import { motion } from "framer-motion";
import { SURFACE_GRAD, TEXT_MID } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";
import { AccentStrip, ColourPill, HeaderBar, HeaderLabel } from "../primitives";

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
			<AccentStrip colour={RADIO_ORANGE} />
			<HeaderBar style={{ padding: "8px 14px", gap: 12 }}>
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

				<HeaderLabel colour={RADIO_ORANGE}>TEAM RADIO</HeaderLabel>

				{driver && (
					<div
						style={{
							marginLeft: "auto",
							display: "flex",
							alignItems: "stretch",
							gap: 8,
						}}
					>
						<ColourPill
							colour={driver.teamColour}
							inset={0}
							width={4}
						/>
						<span
							style={{
								fontWeight: 800,
								color: "#fff",
								fontSize: 18,
								letterSpacing: "0.04em",
								lineHeight: 1.1,
							}}
						>
							{driver.code}
						</span>
					</div>
				)}
			</HeaderBar>

			{event.text && (
				<div
					style={{
						padding: "10px 14px",
						background: SURFACE_GRAD,
						fontSize: 14,
						color: TEXT_MID,
						letterSpacing: "0.02em",
						lineHeight: 1.4,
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
