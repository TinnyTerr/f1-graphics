import { AnimatePresence, motion } from "framer-motion";
import type { AppState, Driver } from "../../../shared/types";
import { BattleCard } from "./BattleCard";
import { DriverCard } from "./DriverCard";

function slideIn(delay = 0) {
	return {
		initial: { y: 80, opacity: 0 },
		animate: { y: 0, opacity: 1 },
		exit: {
			y: 80,
			opacity: 0,
			transition: { duration: 0.22, ease: "easeIn" as const },
		},
		transition: { duration: 0.32, ease: "easeOut" as const, delay },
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
			<AnimatePresence>
				<motion.div key="battle" {...slideIn()}>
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
		<div style={{ display: "flex", gap: 16 }}>
			<AnimatePresence>
				{cards.map((driver, i) => (
					<motion.div key={driver.code} {...slideIn(i * 0.06)}>
						<DriverCard driver={driver} />
					</motion.div>
				))}
			</AnimatePresence>
		</div>
	);
}
