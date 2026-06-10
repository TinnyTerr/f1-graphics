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
				borderLeft: `4px solid ${style.border}`,
				borderRadius: RADIUS_OUTER,
				padding: "10px 20px",
				display: "flex",
				alignItems: "center",
				gap: 14,
				fontFamily: FONT_BROADCAST,
				whiteSpace: "nowrap",
				boxShadow: "0 6px 28px rgba(0,0,0,0.75)",
			}}
		>
			<span
				style={{
					fontSize: 9,
					fontWeight: 800,
					color: style.colour,
					letterSpacing: "0.22em",
					textTransform: "uppercase",
					borderRight: `1px solid rgba(255,255,255,0.1)`,
					paddingRight: 14,
					lineHeight: 1,
				}}
			>
				{style.label}
			</span>
			<span
				style={{
					fontSize: 14,
					fontWeight: 600,
					color: "#fff",
					letterSpacing: "0.04em",
				}}
			>
				{message.message}
			</span>
		</div>
	);
}
