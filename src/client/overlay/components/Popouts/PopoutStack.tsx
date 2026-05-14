import { AnimatePresence, motion } from "framer-motion";
import type { Driver } from "../../../shared/types";
import type { QueuedEvent } from "../../hooks/useGraphicEvents";
import { FastestLapPopout } from "./FastestLapPopout";
import { OvertakePopout } from "./OvertakePopout";
import { PitInPopout, PitOutPopout } from "./PitStopPopout";
import { RadioBanner } from "./RadioBanner";

function PopoutCard({
	item,
	drivers,
}: {
	item: QueuedEvent;
	drivers: Driver[];
}) {
	const { event } = item;
	switch (event.kind) {
		case "overtake":
			return <OvertakePopout event={event} drivers={drivers} />;
		case "pit_in":
			return <PitInPopout event={event} drivers={drivers} />;
		case "pit_out":
			return <PitOutPopout event={event} drivers={drivers} />;
		case "fastest_lap":
			return <FastestLapPopout event={event} drivers={drivers} />;
		case "radio":
			return <RadioBanner event={event} drivers={drivers} />;
		default:
			return null;
	}
}

export function PopoutStack({
	queue,
	drivers,
}: {
	queue: QueuedEvent[];
	drivers: Driver[];
}) {
	if (queue.length === 0) return null;

	return (
		<div
			style={{
				position: "absolute",
				bottom: 100,
				right: 20,
				display: "flex",
				flexDirection: "column-reverse",
				gap: 6,
				zIndex: 200,
				pointerEvents: "none",
			}}
		>
			<AnimatePresence initial={false}>
				{queue.map((item) => (
					<motion.div
						key={item.id}
						initial={{ x: 360, opacity: 0 }}
						animate={{ x: 0, opacity: 1 }}
						exit={{
							x: 360,
							opacity: 0,
							transition: { duration: 0.2, ease: "easeIn" },
						}}
						transition={{ duration: 0.28, ease: "easeOut" }}
						style={{
							width: 340,
							fontFamily: "Titillium Web, Arial, sans-serif",
							overflow: "hidden",
							border: "1px solid rgba(255,255,255,0.08)",
							boxShadow: "0 4px 20px rgba(0,0,0,0.6)",
						}}
					>
						<PopoutCard item={item} drivers={drivers} />
					</motion.div>
				))}
			</AnimatePresence>
		</div>
	);
}
