import { AnimatePresence, motion } from "framer-motion";
import {
	BORDER_DIM,
	BORDER_MID,
	FONT_BROADCAST,
	HEADER_GRAD,
	RADIUS_OUTER,
	SHADOW_PANEL,
	SURFACE_DEEP,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";

const PIP_W = 480;
const PIP_H = 270;
const LABEL_H = 36;

export function OnboardPiP({ driver }: { driver: Driver | undefined }) {
	return (
		<AnimatePresence mode="wait">
			{driver && (
				<motion.div
					key={driver.code}
					initial={{ opacity: 0, x: -14, scale: 0.97 }}
					animate={{
						opacity: 1,
						x: 0,
						scale: 1,
						transition: { duration: 0.28, ease: "easeOut" },
					}}
					exit={{
						opacity: 0,
						x: -10,
						scale: 0.98,
						transition: { duration: 0.16, ease: "easeIn" },
					}}
					style={{
						width: PIP_W,
						marginLeft: 10,
						flexShrink: 0,
						display: "flex",
						flexDirection: "column",
						borderRadius: RADIUS_OUTER,
						border: `1px solid ${BORDER_MID}`,
						boxShadow: SHADOW_PANEL,
						background: SURFACE_GRAD,
						overflow: "hidden",
						fontFamily: FONT_BROADCAST,
						transformOrigin: "left center",
					}}
				>
					{/* ── Label bar ── */}
					<div
						style={{
							height: LABEL_H,
							background: HEADER_GRAD,
							borderBottom: `2px solid ${driver.teamColour}`,
							display: "flex",
							alignItems: "center",
							gap: 0,
							flexShrink: 0,
							overflow: "hidden",
						}}
					>
						{/* Team colour accent */}
						<div
							style={{
								width: 4,
								alignSelf: "stretch",
								background: driver.teamColour,
								flexShrink: 0,
							}}
						/>
						{/* Position */}
						<div
							style={{
								width: 36,
								textAlign: "center",
								fontSize: 16,
								fontWeight: 900,
								color: "#fff",
								letterSpacing: "-0.03em",
								flexShrink: 0,
							}}
						>
							{driver.position}
						</div>
						{/* Name */}
						<div style={{ flex: 1, paddingLeft: 4 }}>
							<span
								style={{
									fontSize: 9,
									fontWeight: 600,
									color: "rgba(255,255,255,0.45)",
									letterSpacing: "0.1em",
									textTransform: "uppercase",
									display: "block",
									lineHeight: 1,
								}}
							>
								{driver.firstName.toUpperCase()}
							</span>
							<span
								style={{
									fontSize: 15,
									fontWeight: 900,
									color: "#fff",
									letterSpacing: "0.04em",
									textTransform: "uppercase",
									lineHeight: 1.1,
								}}
							>
								{driver.lastName.toUpperCase()}
							</span>
						</div>
						{/* ONBOARD badge */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 6,
								padding: "3px 10px",
								marginRight: 8,
								background: "rgba(255,255,255,0.06)",
								border: `1px solid ${BORDER_DIM}`,
								borderRadius: 2,
								fontSize: 8,
								fontWeight: 800,
								color: "rgba(255,255,255,0.55)",
								letterSpacing: "0.18em",
								textTransform: "uppercase",
								flexShrink: 0,
							}}
						>
							<motion.span
								animate={{ opacity: [1, 0.25, 1] }}
								transition={{
									duration: 1.6,
									repeat: Infinity,
									ease: "easeInOut",
								}}
								style={{
									width: 5,
									height: 5,
									borderRadius: "50%",
									background: "#e02020",
									flexShrink: 0,
								}}
							/>
							ONBOARD
						</div>
					</div>

					{/* ── Video area ── */}
					<div
						style={{
							width: "100%",
							height: PIP_H,
							background: SURFACE_DEEP,
							position: "relative",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							overflow: "hidden",
						}}
					>
						{/* Corner marks */}
						{(
							[
								{ top: 8, left: 8 },
								{ top: 8, right: 8 },
								{ bottom: 8, left: 8 },
								{ bottom: 8, right: 8 },
							] as React.CSSProperties[]
						).map((pos, i) => (
							<div
								// biome-ignore lint/suspicious/noArrayIndexKey: positional
								key={i}
								style={{
									position: "absolute",
									width: 12,
									height: 12,
									borderColor: "rgba(255,255,255,0.12)",
									borderStyle: "solid",
									borderWidth: 0,
									borderTopWidth: "top" in pos ? 1 : 0,
									borderBottomWidth: "bottom" in pos ? 1 : 0,
									borderLeftWidth: "left" in pos ? 1 : 0,
									borderRightWidth: "right" in pos ? 1 : 0,
									...pos,
								}}
							/>
						))}

						{/* Driver code watermark */}
						<span
							style={{
								fontSize: 72,
								fontWeight: 900,
								color: "rgba(255,255,255,0.03)",
								letterSpacing: "0.08em",
								userSelect: "none",
								pointerEvents: "none",
							}}
						>
							{driver.code}
						</span>
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
