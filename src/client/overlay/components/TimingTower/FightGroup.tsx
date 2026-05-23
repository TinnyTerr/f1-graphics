import { motion } from "framer-motion";
import { PURPLE } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";

function FullNameRow({ driver }: { driver: Driver }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				height: 34,
				borderLeft: `4px solid ${driver.teamColour}`,
				background: "rgba(255,255,255,0.05)",
				marginBottom: 1,
				padding: "0 8px 0 0",
			}}
		>
			<div
				style={{
					width: 28,
					textAlign: "center",
					color: "#fff",
					fontSize: 13,
					fontWeight: 700,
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
					letterSpacing: "0.01em",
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
				{/* FIGHT label above */}
				<div
					style={{
						padding: "3px 8px",
						background: "rgba(255,200,0,0.08)",
						borderTop: "1px solid rgba(255,200,0,0.25)",
						fontSize: 8,
						fontWeight: 700,
						color: "#FFD700",
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						textAlign: "center",
					}}
				>
					FIGHT FOR {label}
				</div>

				{/* Fight block */}
				<div
					style={{
						background: "rgba(255,200,0,0.04)",
						borderLeft: "2px solid rgba(255,200,0,0.25)",
						paddingLeft: 2,
					}}
				>
					<FullNameRow driver={d1} />

					{/* Gap display — 2 rows of space */}
					<div
						style={{
							height: 69,
							background: "rgba(0,0,0,0.5)",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							marginBottom: 1,
						}}
					>
						<motion.span
							animate={{ opacity: [1, 0.55, 1] }}
							transition={{
								duration: 0.4,
								repeat: Infinity,
								ease: "easeInOut",
							}}
							style={{
								fontSize: 34,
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

					{/* Filler */}
					<div
						style={{
							height: 34,
							background: "rgba(0,0,0,0.2)",
							marginBottom: 1,
						}}
					/>
				</div>
			</div>
		);
	}

	// 3-4 drivers: show fight header + highlighted rows
	return (
		<div>
			<div
				style={{
					padding: "3px 8px",
					background: "rgba(255,200,0,0.08)",
					borderTop: "1px solid rgba(255,200,0,0.25)",
					fontSize: 8,
					fontWeight: 700,
					color: "#FFD700",
					letterSpacing: "0.18em",
					textTransform: "uppercase",
					textAlign: "center",
				}}
			>
				FIGHT FOR {label}
			</div>
			{drivers.map((d) => (
				<div
					key={d.number}
					style={{
						display: "flex",
						alignItems: "center",
						height: 34,
						background: "rgba(255,200,0,0.06)",
						borderLeft: `4px solid ${d.teamColour}`,
						outline: "1px solid rgba(255,200,0,0.18)",
						outlineOffset: -1,
						marginBottom: 1,
						padding: "0 8px 0 0",
					}}
				>
					<div
						style={{
							width: 28,
							textAlign: "center",
							color: "#fff",
							fontSize: 13,
							fontWeight: 700,
						}}
					>
						{d.position}
					</div>
					<div
						style={{
							flex: 1,
							color: "#fff",
							fontSize: 12,
							fontWeight: 700,
						}}
					>
						{d.code}
					</div>
					<div
						style={{
							fontSize: 11,
							color: "#bbb",
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{d.interval}
					</div>
				</div>
			))}
		</div>
	);
}
