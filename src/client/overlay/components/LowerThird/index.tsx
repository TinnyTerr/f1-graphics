import { AnimatePresence, motion } from "framer-motion";
import type { AppState, Driver } from "../../../shared/types";
import { BattleCard } from "./BattleCard";
import { DriverCard } from "./DriverCard";
import { HistoryCard } from "./HistoryCard";
import { LapCard } from "./LapCard";
import { PodiumCard } from "./PodiumCard";
import { SectorCard } from "./SectorCard";

const CARD_ENTER = {
	initial: { y: 60, opacity: 0, scale: 0.97 },
	animate: { y: 0, opacity: 1, scale: 1 },
	exit: {
		y: 50,
		opacity: 0,
		scale: 0.97,
		transition: { duration: 0.2, ease: "easeIn" as const },
	},
	transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const },
};

function cardEnter(delay = 0) {
	return { ...CARD_ENTER, transition: { ...CARD_ENTER.transition, delay } };
}

export function LowerThird({ state }: { state: AppState }) {
	const config = state.graphics.lowerThird;
	const drivers = state.drivers;

	const find = (code: string): Driver | undefined =>
		drivers.find((d) => d.code === code);

	let content: React.ReactNode = null;

	if (config) {
		if (config.type === "battle") {
			const [codeA, codeB] = config.drivers;
			const dA = codeA ? find(codeA) : undefined;
			const dB = codeB ? find(codeB) : undefined;
			if (dA && dB) {
				const ahead = dA.position <= dB.position ? dA : dB;
				const behind = dA.position <= dB.position ? dB : dA;
				content = (
					<motion.div
						key={`battle-${ahead.code}-${behind.code}`}
						{...CARD_ENTER}
					>
						<BattleCard ahead={ahead} behind={behind} />
					</motion.div>
				);
			}
		} else if (config.type === "sector") {
			const [codeA, codeB] = config.drivers;
			const dA = codeA ? find(codeA) : undefined;
			const dB = codeB ? find(codeB) : undefined;
			if (dA && dB) {
				const left = dA.position <= dB.position ? dA : dB;
				const right = dA.position <= dB.position ? dB : dA;
				content = (
					<motion.div
						key={`sector-${left.code}-${right.code}`}
						{...CARD_ENTER}
					>
						<SectorCard left={left} right={right} />
					</motion.div>
				);
			} else if (dA) {
				content = (
					<motion.div key={`sector-${dA.code}`} {...CARD_ENTER}>
						<SectorCard left={dA} />
					</motion.div>
				);
			}
		} else if (config.type === "lap") {
			const [codeA, codeB] = config.drivers;
			const dA = codeA ? find(codeA) : undefined;
			const dB = codeB ? find(codeB) : undefined;
			if (dA && dB) {
				const left = dA.position <= dB.position ? dA : dB;
				const right = dA.position <= dB.position ? dB : dA;
				content = (
					<motion.div
						key={`lap-${left.code}-${right.code}`}
						{...CARD_ENTER}
					>
						<LapCard left={left} right={right} />
					</motion.div>
				);
			} else if (dA) {
				content = (
					<motion.div key={`lap-${dA.code}`} {...CARD_ENTER}>
						<LapCard left={dA} />
					</motion.div>
				);
			}
		} else if (config.type === "history") {
			const cards = config.drivers
				.map(find)
				.filter((d): d is Driver => !!d)
				.slice(0, 3);
			if (cards.length > 0) {
				content = (
					<motion.div
						key={`history-${config.drivers.join("-")}`}
						{...CARD_ENTER}
					>
						<HistoryCard drivers={cards} />
					</motion.div>
				);
			}
		} else if (config.type === "podium") {
			content = (
				<motion.div key="podium" {...CARD_ENTER}>
					<PodiumCard drivers={drivers} />
				</motion.div>
			);
		} else {
			const cards = config.drivers
				.map(find)
				.filter((d): d is Driver => !!d)
				.slice(0, 3);
			if (cards.length > 0) {
				content = (
					<motion.div
						key={`simple-${cards.map((c) => c.code).join("-")}`}
						style={{ display: "flex", gap: 6 }}
					>
						{cards.map((driver, i) => (
							<motion.div
								key={driver.code}
								{...cardEnter(i * 0.07)}
							>
								<DriverCard driver={driver} />
							</motion.div>
						))}
					</motion.div>
				);
			}
		}
	}

	return <AnimatePresence mode="wait">{content}</AnimatePresence>;
}
