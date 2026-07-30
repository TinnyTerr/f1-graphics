import { F1_RED } from "../../../shared/colours";
import type { Driver, Series } from "../../../shared/types";
import { Bar, Identity, PositionNumeral, SponsorTab } from "./parts";

const CARD_WIDTH = 1600;
const CENTRE_WIDTH = 420;

const ORDINALS = ["TH", "ST", "ND", "RD"];

function ordinal(n: number): string {
	const v = n % 100;
	return ORDINALS[(v - 20) % 10] ?? ORDINALS[v] ?? "TH";
}

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	return (
		<div
			style={{
				flex: 1,
				minWidth: 0,
				display: "flex",
				alignItems: "center",
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<PositionNumeral position={driver.position} />
			<div
				style={{
					flex: 1,
					minWidth: 0,
					display: "flex",
					alignItems: "center",
					justifyContent: mirrored ? "flex-end" : "flex-start",
					padding: mirrored ? "0 0 0 16px" : "0 16px 0 0",
				}}
			>
				<Identity driver={driver} mirrored={mirrored} />
			</div>
		</div>
	);
}

/**
 * "BATTLE FOR nTH / n LAPS / STRIKING DISTANCE" — the storyline card the world
 * feed runs over a sustained fight. The lap count and striking-distance call
 * are operator-set rather than derived.
 */
export function BattleForCard({
	ahead,
	behind,
	laps,
	striking = false,
	series = "F1",
	label,
}: {
	ahead: Driver;
	behind: Driver;
	laps?: number;
	striking?: boolean;
	series?: Series;
	label?: string | null;
}) {
	const pos = ahead.position;
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
			<SponsorTab series={series} label={label} />
			<Bar width={CARD_WIDTH}>
				<DriverBlock driver={ahead} mirrored={false} />

				<div
					style={{
						width: CENTRE_WIDTH,
						flexShrink: 0,
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						justifyContent: "center",
						gap: 8,
					}}
				>
					<div
						style={{
							display: "flex",
							alignItems: "baseline",
							gap: 12,
						}}
					>
						<span
							style={{
								color: "#fff",
								fontSize: 26,
								fontWeight: 400,
								letterSpacing: "0.03em",
								lineHeight: 1,
							}}
						>
							BATTLE FOR
						</span>
						<span
							style={{
								color: "#fff",
								fontSize: 30,
								fontWeight: 800,
								lineHeight: 1,
							}}
						>
							{pos}
							<span style={{ fontSize: 20 }}>{ordinal(pos)}</span>
						</span>
					</div>

					{laps !== undefined && (
						<div
							style={{
								display: "flex",
								alignItems: "baseline",
								gap: 10,
							}}
						>
							<span
								style={{
									color: "#fff",
									fontSize: 34,
									fontWeight: 800,
									lineHeight: 1,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								{laps}
							</span>
							<span
								style={{
									color: "#fff",
									fontSize: 27,
									fontWeight: 400,
									letterSpacing: "0.03em",
									lineHeight: 1,
								}}
							>
								{laps === 1 ? "LAP" : "LAPS"}
							</span>
						</div>
					)}

					{striking && (
						<span
							style={{
								color: F1_RED,
								fontSize: 21,
								fontWeight: 400,
								letterSpacing: "0.03em",
								lineHeight: 1,
							}}
						>
							STRIKING DISTANCE
						</span>
					)}
				</div>

				<DriverBlock driver={behind} mirrored={true} />
			</Bar>
		</div>
	);
}
