import { motion } from "framer-motion";
import { F1_RED, SURFACE_GRAD, TEXT_DIM } from "../../../shared/colours";
import type { Driver, GraphicEvent } from "../../../shared/types";
import { AccentStrip, ColourPill, HeaderBar, HeaderLabel } from "../primitives";

type OvertakeEvent = Extract<GraphicEvent, { kind: "overtake" }>;

function DriverBlock({
	driver,
	label,
}: {
	driver: Driver | undefined;
	label: "OVERTAKES" | "OVERTAKEN BY";
}) {
	if (!driver) return null;
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
			<span
				style={{
					fontSize: 8,
					fontWeight: 800,
					color: TEXT_DIM,
					letterSpacing: "0.2em",
					textTransform: "uppercase",
				}}
			>
				{label}
			</span>
			<div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
				<ColourPill colour={driver.teamColour} inset={0} width={4} />
				<div
					style={{ display: "flex", flexDirection: "column", gap: 2 }}
				>
					<span
						style={{
							fontWeight: 800,
							color: "#fff",
							fontSize: 22,
							letterSpacing: "0.02em",
							lineHeight: 1,
						}}
					>
						{driver.code}
					</span>
					<span
						style={{
							fontSize: 10,
							color: TEXT_DIM,
							letterSpacing: "0.08em",
						}}
					>
						P{driver.position}
					</span>
				</div>
			</div>
		</div>
	);
}

export function OvertakePopout({
	event,
	drivers,
}: {
	event: OvertakeEvent;
	drivers: Driver[];
}) {
	const gainer = drivers.find((d) => d.code === event.driver);
	const overtaken = event.overtaken
		? drivers.find((d) => d.code === event.overtaken)
		: undefined;

	return (
		<>
			{/* Header */}
			<AccentStrip colour={F1_RED} />
			<HeaderBar style={{ padding: "8px 14px" }}>
				<span style={{ fontSize: 14, lineHeight: 1 }}>⬆</span>
				<HeaderLabel colour="#fff">OVERTAKE</HeaderLabel>
				{event.turn && (
					<span
						style={{
							marginLeft: "auto",
							fontSize: 10,
							color: TEXT_DIM,
							letterSpacing: "0.1em",
							textTransform: "uppercase",
						}}
					>
						{event.turn}
					</span>
				)}
			</HeaderBar>

			{/* Body */}
			<div
				style={{
					padding: "12px 14px",
					background: SURFACE_GRAD,
					display: "flex",
					alignItems: "center",
					gap: 0,
				}}
			>
				<DriverBlock driver={gainer} label="OVERTAKES" />

				{overtaken && (
					<>
						{/* Arrow */}
						<motion.div
							initial={{ scale: 0.5, opacity: 0 }}
							animate={{ scale: 1, opacity: 1 }}
							transition={{
								delay: 0.15,
								type: "spring",
								stiffness: 300,
								damping: 18,
							}}
							style={{
								flex: 1,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								padding: "0 8px",
							}}
						>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: 2,
								}}
							>
								<div
									style={{
										width: 24,
										height: 2,
										background: F1_RED,
										borderRadius: 1,
									}}
								/>
								<div
									style={{
										width: 0,
										height: 0,
										borderTop: "6px solid transparent",
										borderBottom: "6px solid transparent",
										borderLeft: `10px solid ${F1_RED}`,
									}}
								/>
							</div>
						</motion.div>

						<DriverBlock driver={overtaken} label="OVERTAKEN BY" />
					</>
				)}
			</div>
		</>
	);
}
