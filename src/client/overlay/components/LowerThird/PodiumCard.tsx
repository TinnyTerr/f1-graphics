import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
	BORDER_DIM,
	FONT_BROADCAST,
	GOLD,
	TEXT_DIM,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ColourPill, Panel, PositionChip } from "../primitives";

const PODIUM_WIDTH = 300;

const POSITION_LABEL: Record<number, string> = {
	1: "1ST",
	2: "2ND",
	3: "3RD",
};

function PodiumDriverCard({
	driver,
	isFirst,
}: {
	driver: Driver;
	isFirst: boolean;
}) {
	const [showConstructor, setShowConstructor] = useState(false);
	const teamCol = driver.teamColour;

	useEffect(() => {
		if (!isFirst) return;
		const t = setTimeout(() => setShowConstructor(true), 1800);
		return () => clearTimeout(t);
	}, [isFirst]);

	return (
		<Panel style={{ width: PODIUM_WIDTH }}>
			{isFirst && <div style={{ height: 3, background: GOLD }} />}

			{/* Main card */}
			<div
				style={{
					display: "flex",
					alignItems: "stretch",
					gap: 12,
					height: isFirst ? 104 : 96,
					overflow: "hidden",
				}}
			>
				<ColourPill colour={teamCol} width={5} inset={8} />

				{/* Position chip + label */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						justifyContent: "center",
						gap: 4,
						flexShrink: 0,
					}}
				>
					<PositionChip
						position={driver.position}
						size={isFirst ? 40 : 34}
						background={isFirst ? GOLD : undefined}
						color={isFirst ? "#0a0a10" : undefined}
					/>
					<span
						style={{
							fontSize: 8,
							fontWeight: 800,
							color: isFirst ? GOLD : TEXT_DIM,
							letterSpacing: "0.12em",
						}}
					>
						{POSITION_LABEL[driver.position] ?? ""}
					</span>
				</div>

				{/* Name block */}
				<div
					style={{
						flex: 1,
						paddingRight: 14,
						display: "flex",
						flexDirection: "column",
						justifyContent: "center",
						gap: 3,
						minWidth: 0,
					}}
				>
					<span
						style={{
							fontSize: 10,
							fontWeight: 600,
							color: TEXT_DIM,
							letterSpacing: "0.1em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						{driver.firstName.toUpperCase()}
					</span>
					<span
						style={{
							fontSize: isFirst ? 29 : 25,
							fontWeight: 800,
							color: "#fff",
							lineHeight: 1,
							letterSpacing: "0.01em",
							textTransform: "uppercase",
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
						}}
					>
						{driver.lastName.toUpperCase()}
					</span>
				</div>
			</div>

			{/* Winning Constructor strip — only for P1, slides up */}
			{isFirst && (
				<AnimatePresence>
					{showConstructor && (
						<motion.div
							initial={{ height: 0, opacity: 0 }}
							animate={{ height: 34, opacity: 1 }}
							exit={{ height: 0, opacity: 0 }}
							transition={{
								duration: 0.35,
								ease: [0.22, 1, 0.36, 1],
							}}
							style={{
								overflow: "hidden",
								background: teamCol,
								borderTop: `1px solid ${BORDER_DIM}`,
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								justifyContent: "center",
								gap: 2,
							}}
						>
							<span
								style={{
									fontSize: 7,
									fontWeight: 800,
									color: "rgba(255, 255, 255, 0.65)",
									letterSpacing: "0.24em",
									textTransform: "uppercase",
									lineHeight: 1,
								}}
							>
								WINNING CONSTRUCTOR
							</span>
							<span
								style={{
									fontSize: 12,
									fontWeight: 800,
									color: "#fff",
									letterSpacing: "0.1em",
									textTransform: "uppercase",
									lineHeight: 1,
								}}
							>
								{driver.teamName.toUpperCase()}
							</span>
						</motion.div>
					)}
				</AnimatePresence>
			)}
		</Panel>
	);
}

export function PodiumCard({ drivers }: { drivers: Driver[] }) {
	const p1 = drivers.find((d) => d.position === 1);
	const p2 = drivers.find((d) => d.position === 2);
	const p3 = drivers.find((d) => d.position === 3);

	if (!p1 || !p2 || !p3) return null;

	return (
		<div
			style={{
				display: "flex",
				alignItems: "flex-end",
				gap: 6,
				fontFamily: FONT_BROADCAST,
			}}
		>
			{/* Order: 2nd, 1st, 3rd */}
			<PodiumDriverCard driver={p2} isFirst={false} />
			<PodiumDriverCard driver={p1} isFirst={true} />
			<PodiumDriverCard driver={p3} isFirst={false} />
		</div>
	);
}
