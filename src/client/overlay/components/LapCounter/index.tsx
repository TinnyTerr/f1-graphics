import { useEffect, useState } from "react";
import {
	F1_RED,
	RADIUS_INNER,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { SessionInfo } from "../../../shared/types";

const F1D = "'F1Display', 'Arial Narrow', Arial, sans-serif";
const F1W = "'F1Wide', 'Arial Narrow', Arial, sans-serif";
const F1R = "'F1Regular', 'Arial Narrow', Arial, sans-serif";

function formatMs(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function useCountdown(session: SessionInfo): string | null {
	const [tick, setTick] = useState(0);

	useEffect(() => {
		if (session.clockStartedAt === null) return;
		const id = setInterval(() => setTick((n) => n + 1), 500);
		return () => clearInterval(id);
	}, [session.clockStartedAt]);

	if (session.clockStartedAt !== null && session.clockTotalMs !== null) {
		const remaining = session.clockTotalMs - (Date.now() - session.clockStartedAt);
		void tick;
		return formatMs(remaining);
	}
	return session.timeRemaining;
}

export function LapCounter({ session }: { session: SessionInfo }) {
	const isTimed = session.type === "timed";
	const clockRunning = session.clockStartedAt !== null;
	const displayTime = useCountdown(session);

	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	if (!showLap && !showTime) return null;

	return (
		<div
			style={{
				width: 200,
				height: 38,
				background: SURFACE_GRAD,
				borderRadius: RADIUS_INNER,
				borderLeft: `3px solid ${F1_RED}`,
				display: "flex",
				alignItems: "center",
				padding: "0 10px",
				gap: 6,
				boxSizing: "border-box",
				overflow: "hidden",
			}}
		>
			{showLap && (
				<span
					style={{
						fontFamily: F1W,
						fontSize: 9,
						color: "rgba(255,255,255,0.65)",
						letterSpacing: "0.12em",
						flexShrink: 0,
						alignSelf: "flex-start",
						paddingTop: 4,
					}}
				>
					LAP
				</span>
			)}

			{showLap && session.lap !== null && (
				<span
					style={{
						fontFamily: F1D,
						fontSize: 18,
						fontWeight: 700,
						color: "#fff",
						letterSpacing: "-0.01em",
						fontVariantNumeric: "tabular-nums",
						lineHeight: 1,
					}}
				>
					{session.lap}
				</span>
			)}

			{showLap && session.totalLaps !== null && (
				<span
					style={{
						fontFamily: F1R,
						fontSize: 13,
						color: "rgba(255,255,255,0.55)",
						fontVariantNumeric: "tabular-nums",
						letterSpacing: "0.01em",
					}}
				>
					/ {session.totalLaps}
				</span>
			)}

			{showTime && (
				<>
					<span
						style={{
							fontFamily: F1W,
							fontSize: 9,
							color: "rgba(255,255,255,0.65)",
							letterSpacing: "0.10em",
							flexShrink: 0,
							alignSelf: "flex-start",
							paddingTop: 4,
						}}
					>
						{session.sessionSegment ?? "TIME"}
					</span>
					<span
						style={{
							fontFamily: F1D,
							fontSize: 18,
							fontWeight: 700,
							color: clockRunning ? "#FFD700" : "#fff",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.01em",
							lineHeight: 1,
						}}
					>
						{displayTime}
					</span>
				</>
			)}

			{session.isFinalLap && (
				<span
					style={{
						fontFamily: F1W,
						fontSize: 8,
						color: "#FFD700",
						letterSpacing: "0.14em",
						marginLeft: "auto",
					}}
				>
					FINAL
				</span>
			)}
		</div>
	);
}
