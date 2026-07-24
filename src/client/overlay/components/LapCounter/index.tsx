import { useEffect, useState } from "react";
import { F1_RED, GOLD, TEXT_DIM, TEXT_MID } from "../../../shared/colours";
import type { SessionInfo } from "../../../shared/types";
import { ColourPill, Panel } from "../primitives";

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
		const remaining =
			session.clockTotalMs - (Date.now() - session.clockStartedAt);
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
		<Panel
			style={{
				minWidth: 260,
				height: 56,
				display: "flex",
				alignItems: "center",
				paddingRight: 16,
				gap: 10,
				boxSizing: "border-box",
			}}
		>
			<ColourPill colour={F1_RED} inset={8} />

			{showLap && (
				<span
					style={{
						fontSize: 10,
						fontWeight: 800,
						color: TEXT_DIM,
						letterSpacing: "0.18em",
						flexShrink: 0,
						alignSelf: "flex-start",
						paddingTop: 8,
					}}
				>
					LAP
				</span>
			)}

			{showLap && session.lap !== null && (
				<span
					style={{
						fontSize: 30,
						fontWeight: 800,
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
						fontSize: 16,
						fontWeight: 400,
						color: TEXT_MID,
						fontVariantNumeric: "tabular-nums",
						letterSpacing: "0.01em",
						alignSelf: "flex-end",
						paddingBottom: 6,
					}}
				>
					/ {session.totalLaps}
				</span>
			)}

			{showTime && (
				<>
					<span
						style={{
							fontSize: 10,
							fontWeight: 800,
							color: TEXT_DIM,
							letterSpacing: "0.15em",
							textTransform: "uppercase",
							flexShrink: 0,
							alignSelf: "flex-start",
							paddingTop: 8,
						}}
					>
						{session.sessionSegment ?? "TIME"}
					</span>
					<span
						style={{
							fontSize: 30,
							fontWeight: 800,
							color: clockRunning ? GOLD : "#fff",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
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
						fontSize: 9,
						fontWeight: 800,
						color: GOLD,
						letterSpacing: "0.18em",
						marginLeft: "auto",
					}}
				>
					FINAL
				</span>
			)}
		</Panel>
	);
}
