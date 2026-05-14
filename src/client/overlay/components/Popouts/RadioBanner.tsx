import { motion } from "framer-motion";
import type { Driver, GraphicEvent } from "../../../shared/types";

type RadioEvent = Extract<GraphicEvent, { kind: "radio" }>;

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
					padding: "5px 12px",
					background: "rgba(12,12,12,0.97)",
					borderBottom: "1px solid rgba(255,165,0,0.25)",
					display: "flex",
					alignItems: "center",
					gap: 12,
				}}
			>
				{driver && (
					<span
						style={{ fontWeight: 700, color: "#fff", fontSize: 12 }}
					>
						{driver.code}
					</span>
				)}
				<span
					style={{
						fontWeight: 700,
						color: "#FF8800",
						fontSize: 10,
						letterSpacing: "0.12em",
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
								background: "#FF8800",
								borderRadius: 1,
							}}
						/>
					))}
				</motion.div>
			</div>
			{event.text && (
				<div
					style={{
						padding: "6px 12px",
						background: "rgba(12,12,12,0.97)",
						fontSize: 11,
						color: "#ccc",
					}}
				>
					{event.text}
				</div>
			)}
		</>
	);
}
