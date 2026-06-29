import { AnimatePresence, motion } from "framer-motion";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	FONT_BROADCAST,
	RADIUS_OUTER,
} from "../../../shared/colours";
import type { RaceControlMessage } from "../../../shared/types";
import { RC_SOURCE_STYLES } from "../../../shared/types";

export function NotificationBanner({
	messages,
}: {
	messages: RaceControlMessage[];
}) {
	const active = [...messages].sort((a, b) => {
		const pri = { critical: 2, warning: 1, info: 0 };
		return pri[b.priority] - pri[a.priority] || b.timestamp - a.timestamp;
	})[0];

	return (
		<AnimatePresence>
			{active && (
				<motion.div
					key={active.id}
					initial={{ opacity: 0, y: -24 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -24 }}
					transition={SPRING.snappy}
				>
					<RCBanner message={active} />
				</motion.div>
			)}
		</AnimatePresence>
	);
}

function RCBanner({ message }: { message: RaceControlMessage }) {
	const style = RC_SOURCE_STYLES[message.source];
	return (
		<div
			style={{
				background: style.bg,
				border: `1px solid ${BORDER_DIM}`,
				borderLeft: `5px solid ${style.border}`,
				borderRadius: RADIUS_OUTER,
				padding: "12px 28px",
				display: "flex",
				alignItems: "center",
				gap: 20,
				fontFamily: FONT_BROADCAST,
				whiteSpace: "nowrap",
				boxShadow: `0 8px 36px rgba(0,0,0,0.8), 0 0 0 1px ${style.border}22`,
			}}
		>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: 2,
					borderRight: `1px solid rgba(255,255,255,0.12)`,
					paddingRight: 20,
					flexShrink: 0,
				}}
			>
				<span
					style={{
						fontSize: 8,
						fontWeight: 800,
						color: style.colour,
						letterSpacing: "0.28em",
						textTransform: "uppercase",
						lineHeight: 1,
						opacity: 0.75,
					}}
				>
					RACE CONTROL
				</span>
				<span
					style={{
						fontSize: 12,
						fontWeight: 900,
						color: style.colour,
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{style.label}
				</span>
			</div>
			<span
				style={{
					fontSize: 18,
					fontWeight: 700,
					color: "#fff",
					letterSpacing: "0.03em",
				}}
			>
				{message.message}
			</span>
		</div>
	);
}
