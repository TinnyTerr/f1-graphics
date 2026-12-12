import { AnimatePresence, motion } from "framer-motion";
import { GREEN, PURPLE, RED, SECTOR_COLOUR } from "../../../shared/colours";
import type { AppState, Driver } from "../../../shared/types";
import { BattleCard } from "../../components/LowerThird/BattleCard";
import { HistoryCard } from "../../components/LowerThird/HistoryCard";
import { LapCard } from "../../components/LowerThird/LapCard";
import { PodiumCard } from "../../components/LowerThird/PodiumCard";
import { SectorCard } from "../../components/LowerThird/SectorCard";

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";
const C_BLACK = "#050507";
const EASE_2021 = [0.22, 1, 0.36, 1] as const;

const ENTER = {
	initial: { y: 40, opacity: 0 },
	animate: { y: 0, opacity: 1 },
	exit: {
		y: 30,
		opacity: 0,
		transition: { duration: 0.18, ease: "easeIn" as const },
	},
	transition: { duration: 0.3, ease: EASE_2021 },
};

/**
 * 2021 F1 World Feed Driver Lower-Third Card:
 * Tall white position box on the left, thin vertical team-colour bar,
 * dark obsidian body with `First SURNAME` + italic car number on top,
 * team name below, and rounded bottom-right corner.
 */
function DriverCard2021({ driver }: { driver: Driver }) {
	const teamCol = driver.teamColour;
	return (
		<div
			style={{
				width: 440,
				height: 68,
				background: `linear-gradient(90deg, ${C_BLACK} 0%, rgba(12, 14, 20, 0.96) 72%, ${teamCol}38 100%)`,
				borderRadius: "4px 4px 10px 4px",
				overflow: "hidden",
				display: "flex",
				alignItems: "center",
				padding: "0 18px 0 8px",
				gap: 12,
				fontFamily: FONT_2021,
				boxShadow: "0 6px 24px rgba(0,0,0,0.55)",
				position: "relative",
			}}
		>
			{/* Tall white position box */}
			<div
				style={{
					width: 52,
					height: 52,
					borderRadius: 4,
					background: "#FFFFFF",
					color: C_BLACK,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					fontSize: 32,
					fontWeight: 900,
					lineHeight: 1,
					fontVariantNumeric: "tabular-nums",
					flexShrink: 0,
				}}
			>
				{driver.position}
			</div>

			{/* Thin vertical team colour bar */}
			<div
				style={{
					width: 4,
					height: 44,
					borderRadius: 1,
					background: driver.isFastestLap ? PURPLE : teamCol,
					flexShrink: 0,
				}}
			/>

			{/* Driver name + car number + team */}
			<div
				style={{
					flex: 1,
					minWidth: 0,
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 2,
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "baseline",
						gap: 8,
						whiteSpace: "nowrap",
						overflow: "hidden",
					}}
				>
					<span
						style={{
							color: "#FFFFFF",
							fontSize: 22,
							fontWeight: 400,
							lineHeight: 1.05,
						}}
					>
						{driver.firstName}
					</span>
					<span
						style={{
							color: "#FFFFFF",
							fontSize: 24,
							fontWeight: 900,
							letterSpacing: "0.02em",
							textTransform: "uppercase",
							lineHeight: 1.05,
						}}
					>
						{driver.lastName.toUpperCase()}
					</span>
					<span
						style={{
							color: teamCol,
							fontSize: 22,
							fontWeight: 900,
							fontStyle: "italic",
							marginLeft: 4,
							lineHeight: 1.05,
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{driver.number}
					</span>
				</div>
				<span
					style={{
						color: "#B4B7C2",
						fontSize: 15,
						fontWeight: 600,
						lineHeight: 1.1,
						letterSpacing: "0.01em",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
					}}
				>
					{driver.teamName}
				</span>
			</div>

			{/* Diagonal subtle team accent slash on right */}
			<div
				style={{
					position: "absolute",
					right: -12,
					top: 0,
					bottom: 0,
					width: 28,
					background: `linear-gradient(180deg, ${teamCol}CC 0%, ${teamCol}55 100%)`,
					transform: "skewX(-22deg)",
					pointerEvents: "none",
				}}
			/>
		</div>
	);
}

// Keep unused imports referenced for future 2021 card specializations
void GREEN;
void RED;
void SECTOR_COLOUR;

export function LowerThird2021({ state }: { state: AppState }) {
	const config = state.graphics.lowerThird;
	const drivers = state.drivers;
	const find = (code: string): Driver | undefined =>
		drivers.find((d) => d.code === code);

	let content: React.ReactNode = null;

	if (config) {
		if (config.type === "simple") {
			const cards = config.drivers
				.map(find)
				.filter((d): d is Driver => !!d)
				.slice(0, 3);
			if (cards.length > 0) {
				content = (
					<motion.div
						key={`simple-2021-${cards.map((c) => c.code).join("-")}`}
						style={{ display: "flex", gap: 14 }}
					>
						{cards.map((driver, i) => (
							<motion.div
								key={driver.code}
								{...ENTER}
								transition={{
									...ENTER.transition,
									delay: i * 0.08,
								}}
							>
								<DriverCard2021 driver={driver} />
							</motion.div>
						))}
					</motion.div>
				);
			}
		} else if (config.type === "battle") {
			const [codeA, codeB] = config.drivers;
			const dA = codeA ? find(codeA) : undefined;
			const dB = codeB ? find(codeB) : undefined;
			if (dA && dB) {
				const ahead = dA.position <= dB.position ? dA : dB;
				const behind = dA.position <= dB.position ? dB : dA;
				content = (
					<motion.div
						key={`battle-${ahead.code}-${behind.code}`}
						{...ENTER}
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
						{...ENTER}
					>
						<SectorCard left={left} right={right} />
					</motion.div>
				);
			} else if (dA) {
				content = (
					<motion.div key={`sector-${dA.code}`} {...ENTER}>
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
						{...ENTER}
					>
						<LapCard left={left} right={right} />
					</motion.div>
				);
			} else if (dA) {
				content = (
					<motion.div key={`lap-${dA.code}`} {...ENTER}>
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
						{...ENTER}
					>
						<HistoryCard drivers={cards} />
					</motion.div>
				);
			}
		} else if (config.type === "podium") {
			content = (
				<motion.div key="podium" {...ENTER}>
					<PodiumCard drivers={drivers} />
				</motion.div>
			);
		}
	}

	return <AnimatePresence mode="wait">{content}</AnimatePresence>;
}
