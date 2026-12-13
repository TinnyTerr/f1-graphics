import { AnimatePresence, motion } from "framer-motion";
import { TIMING } from "../../../shared/animations";
import { LowerThird } from "../../components/LowerThird";
import { NotificationBanner } from "../../components/Notification/NotificationBanner";
import { PopoutStack } from "../../components/Popouts/PopoutStack";
import {
	LivePiP,
	ReplayBug,
	ReplayTransitionCard,
} from "../../components/Replay/ReplayBanner";
import { TimingTower } from "../../components/TimingTower";
import { TrackMap } from "../../components/TrackMap";
import type { OverlayProps } from "../types";

export function ApexOverlay({ state, eventQueue, replayPhase }: OverlayProps) {
	const suppress = replayPhase !== "idle";
	const towerVisible = !suppress && state.graphics.tower.mode !== "hidden";
	const showLower = !suppress && !!state.graphics.lowerThird;
	const showRC = !suppress && state.raceControl.length > 0;
	const showPiP = replayPhase === "active" && state.graphics.livePiP;

	return (
		<>
			{/* ── Replay transition (full-screen entering/exiting) ── */}
			<AnimatePresence>
				{(replayPhase === "entering" || replayPhase === "exiting") && (
					<ReplayTransitionCard key={replayPhase} />
				)}
			</AnimatePresence>

			{/* ── REPLAY bug — top-left ── */}
			<ReplayBug replay={state.graphics.replayBug} phase={replayPhase} />

			{/* ── Live PiP — top-right during replay ── */}
			<LivePiP visible={showPiP} />

			{/* ── Timing Tower — top-left — always mounted to avoid re-entrance churn ── */}
			<motion.div
				animate={{ opacity: towerVisible ? 1 : 0 }}
				transition={{ duration: 0.28, ease: "easeInOut" }}
				style={{
					position: "absolute",
					top: 80,
					left: 20,
					pointerEvents: towerVisible ? "auto" : "none",
				}}
			>
				<TimingTower state={state} />
			</motion.div>

			{/* ── Race control top-centre stack ── */}
			<div
				style={{
					position: "absolute",
					top: 16,
					left: "50%",
					transform: "translateX(-50%)",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: 8,
				}}
			>
				<NotificationBanner
					messages={showRC ? state.raceControl : []}
				/>
			</div>

			{/* ── Lower Third — bottom-centre ── */}
			<div
				style={{
					position: "absolute",
					bottom: 100,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<AnimatePresence>
					{showLower && (
						<motion.div
							key="lower-third"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							transition={TIMING.fade}
							style={{ pointerEvents: "none" }}
						>
							<LowerThird state={state} />
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			{/* ── Track map — top-right ── */}
			{state.graphics.trackMap.svg && (
				<div
					style={{
						position: "absolute",
						top: 80,
						right: 20,
						zIndex: 100,
					}}
				>
					<TrackMap
						svgContent={state.graphics.trackMap.svg}
						miniSectorFlags={state.trackMap.miniSectorFlags ?? []}
						sectorOffset={state.graphics.trackMap.sectorOffset ?? 0}
						driverPositions={state.trackMap.driverPositions ?? {}}
						drivers={state.drivers}
						showDots={state.graphics.trackMap.driverDots ?? true}
						showCodes={state.graphics.trackMap.showCodes ?? true}
						displaySize={state.graphics.trackMap.size ?? 220}
						visible={!suppress && state.graphics.trackMap.visible}
					/>
				</div>
			)}

			{/* ── Popout stack — bottom-right ── */}
			{!suppress && state.graphics.popoutsEnabled && (
				<PopoutStack queue={eventQueue} drivers={state.drivers} />
			)}
		</>
	);
}

export default ApexOverlay;
