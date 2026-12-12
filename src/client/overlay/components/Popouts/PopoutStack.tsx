import { AnimatePresence, motion } from "framer-motion";
import {
	BORDER_MID,
	FONT_BROADCAST,
	RADIUS_OUTER,
	SURFACE_GRAD,
} from "../../../shared/colours";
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

const RENDERABLE_KINDS = new Set([
	"overtake",
	"pit_in",
	"pit_out",
	"fastest_lap",
	"radio",
]);

export function PopoutStack({
	queue,
	drivers,
	excludeKinds,
}: {
	queue: QueuedEvent[];
	drivers: Driver[];
	excludeKinds?: string[];
}) {
	const excluded = excludeKinds ? new Set(excludeKinds) : null;
	const visibleQueue = queue.filter(
		(item) =>
			RENDERABLE_KINDS.has(item.event.kind) &&
			!excluded?.has(item.event.kind),
	);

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
				{visibleQueue.map((item) => (
					<motion.div
						key={item.id}
						initial={{ x: 400, opacity: 0 }}
						animate={{ x: 0, opacity: 1 }}
						exit={{
							x: 400,
							opacity: 0,
							transition: { duration: 0.2, ease: "easeIn" },
						}}
						transition={{ duration: 0.28, ease: "easeOut" }}
						style={{
							width: 380,
							fontFamily: FONT_BROADCAST,
							overflow: "hidden",
							borderRadius: RADIUS_OUTER,
							border: `1px solid ${BORDER_MID}`,
							background: SURFACE_GRAD,
							isolation: "isolate",
						}}
					>
						<PopoutCard item={item} drivers={drivers} />
					</motion.div>
				))}
			</AnimatePresence>
		</div>
	);
}
