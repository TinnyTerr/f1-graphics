import { AnimatePresence, motion } from "framer-motion";
import { SPRING } from "../../../shared/animations";
import type { RaceControlMessage } from "../../../shared/types";
import { RC_SOURCE_STYLES } from "../../../shared/types";

export function NotificationBanner({
	messages,
}: {
	messages: RaceControlMessage[];
}) {
	// Show most recent high-priority message, or any message
	const active = [...messages].sort((a, b) => {
		const pri = { critical: 2, warning: 1, info: 0 };
		return pri[b.priority] - pri[a.priority] || b.timestamp - a.timestamp;
	})[0];

	return (
		<AnimatePresence>
			{active && (
				<motion.div
					key={active.id}
					initial={{ opacity: 0, y: -28 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -28 }}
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
				border: `1px solid ${style.border}`,
				borderRadius: 3,
				padding: "10px 24px",
				display: "flex",
				alignItems: "center",
				gap: 16,
				fontFamily: "Titillium Web, Arial, sans-serif",
				whiteSpace: "nowrap",
				boxShadow: "0 4px 24px rgba(0,0,60,0.65)",
			}}
		>
			<span
				style={{
					fontSize: 11,
					fontWeight: 700,
					color: style.colour,
					letterSpacing: "0.14em",
					borderRight: `1px solid ${style.border}`,
					paddingRight: 16,
					lineHeight: 1,
				}}
			>
				{style.label}
			</span>
			<span
				style={{
					fontSize: 15,
					fontWeight: 600,
					color: "#fff",
					letterSpacing: "0.05em",
				}}
			>
				{message.message}
			</span>
		</div>
	);
}
