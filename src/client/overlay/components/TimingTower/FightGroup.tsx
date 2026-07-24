import { motion } from "framer-motion";
import { BORDER_DIM, PURPLE, SURFACE_DEEP } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ROW_HEIGHT } from "./Row";

function FullNameRow({ driver }: { driver: Driver }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				height: ROW_HEIGHT,
				borderLeft: `5px solid ${driver.teamColour}`,
				background: SURFACE_DEEP,
				borderBottom: `1px solid ${BORDER_DIM}`,
				paddingRight: 9,
			}}
		>
			<div
				style={{
					width: 30,
					textAlign: "center",
					color: "#fff",
					fontSize: 14,
					fontWeight: 800,
					flexShrink: 0,
					letterSpacing: "-0.03em",
				}}
			>
				{driver.position}
			</div>
			<div
				style={{
					flex: 1,
					color: "#fff",
					fontSize: 12,
					fontWeight: 700,
					letterSpacing: "0.02em",
				}}
			>
				{driver.firstName}{" "}
				<span style={{ fontWeight: 900 }}>
					{driver.lastName.toUpperCase()}
				</span>
			</div>
			{driver.isFastestLap && (
				<div
					style={{
						width: 3,
						alignSelf: "stretch",
						background: PURPLE,
						flexShrink: 0,
					}}
				/>
			)}
		</div>
	);
}

export function FightGroup({
	label,
	drivers,
}: {
	label: string;
	drivers: Driver[];
}) {
	if (drivers.length < 2) return null;

	if (drivers.length === 2) {
		const [d1, d2] = drivers as [Driver, Driver];
		return (
			<div>
				{/* Fight label */}
				<div
					style={{
						padding: "4px 10px",
						background: "rgba(58, 48, 14, 0.65)",
						borderTop: "1px solid #41350C",
						borderBottom: "1px solid #28220D",
						fontSize: 8,
						fontWeight: 800,
						color: "#FFD700",
						letterSpacing: "0.22em",
						textTransform: "uppercase",
						textAlign: "center",
					}}
				>
					FIGHT FOR P{d1.position}
				</div>

				{/* Fight block */}
				<div
					style={{
						background: "rgba(30, 27, 18, 0.6)",
						borderLeft: "3px solid #3C310C",
					}}
				>
					<FullNameRow driver={d1} />

					{/* Gap display */}
					<div
						style={{
							height: ROW_HEIGHT * 2,
							background: "rgba(5, 5, 8, 0.7)",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							borderBottom: `1px solid ${BORDER_DIM}`,
						}}
					>
						<motion.span
							animate={{ opacity: [1, 0.5, 1] }}
							transition={{
								duration: 0.5,
								repeat: Infinity,
								ease: "easeInOut",
							}}
							style={{
								fontSize: 36,
								fontWeight: 800,
								color: "#fff",
								letterSpacing: "0.02em",
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{d2.interval}
						</motion.span>
					</div>

					<FullNameRow driver={d2} />
				</div>
			</div>
		);
	}

	// 3-4 drivers: fight header + highlighted rows
	return (
		<div>
			<div
				style={{
					padding: "4px 10px",
					background: "rgba(58, 48, 14, 0.65)",
					borderTop: "1px solid #41350C",
					borderBottom: "1px solid #28220D",
					fontSize: 8,
					fontWeight: 800,
					color: "#FFD700",
					letterSpacing: "0.22em",
					textTransform: "uppercase",
					textAlign: "center",
				}}
			>
				FIGHT FOR {label}
			</div>
			{drivers.map((d) => (
				<div
					key={d.code}
					style={{
						display: "flex",
						alignItems: "center",
						height: ROW_HEIGHT,
						background: "rgba(44, 38, 18, 0.55)",
						borderLeft: `5px solid ${d.teamColour}`,
						outline: "1px solid #30270D",
						outlineOffset: -1,
						borderBottom: `1px solid ${BORDER_DIM}`,
						paddingRight: 9,
					}}
				>
					<div
						style={{
							width: 30,
							textAlign: "center",
							color: "#fff",
							fontSize: 14,
							fontWeight: 800,
							letterSpacing: "-0.03em",
						}}
					>
						{d.position}
					</div>
					<div
						style={{
							flex: 1,
							color: "#fff",
							fontSize: 13,
							fontWeight: 700,
							letterSpacing: "0.05em",
						}}
					>
						{d.code}
					</div>
					<div
						style={{
							fontSize: 11,
							color: "#B6B6B7",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
						}}
					>
						{d.interval}
					</div>
				</div>
			))}
		</div>
	);
}
