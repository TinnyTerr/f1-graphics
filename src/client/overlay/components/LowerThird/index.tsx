import { AnimatePresence, motion } from "framer-motion";
import type { AppState, Driver } from "../../../shared/types";
import { BattleCard } from "./BattleCard";
import { DriverCard } from "./DriverCard";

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
	return {
		...CARD_ENTER,
		transition: { ...CARD_ENTER.transition, delay },
	};
}

export function LowerThird({ state }: { state: AppState }) {
	const config = state.graphics.lowerThird;
	const drivers = state.drivers;

	if (!config) return null;

	const find = (code: string): Driver | undefined =>
		drivers.find((d) => d.code === code);

	if (config.type === "battle" || config.type === "battle_full") {
		const [codeA, codeB] = config.drivers;
		const dA = codeA ? find(codeA) : undefined;
		const dB = codeB ? find(codeB) : undefined;
		if (!dA || !dB) return null;
		const ahead = dA.position <= dB.position ? dA : dB;
		const behind = dA.position <= dB.position ? dB : dA;
		return (
			<AnimatePresence mode="wait">
				<motion.div key={`battle-${codeA}-${codeB}`} {...CARD_ENTER}>
					<BattleCard ahead={ahead} behind={behind} />
				</motion.div>
			</AnimatePresence>
		);
	}

	const cards: Driver[] =
		config.type === "solo" || config.type === "sector"
			? ([find(config.drivers[0] ?? "")].filter(Boolean) as Driver[])
			: config.drivers
					.map(find)
					.filter((d): d is Driver => !!d)
					.slice(0, 3);

	if (cards.length === 0) return null;

	return (
		<div style={{ display: "flex", gap: 6 }}>
			<AnimatePresence>
				{cards.map((driver, i) => (
					<motion.div key={driver.code} {...cardEnter(i * 0.07)}>
						<DriverCard driver={driver} />
					</motion.div>
				))}
			</AnimatePresence>
		</div>
	);
}
