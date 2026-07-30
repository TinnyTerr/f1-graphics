import type { CSSProperties, ReactNode } from "react";
import {
	FONT_BROADCAST,
	SLAB_BODY,
	SLAB_HEADER,
} from "../../../shared/colours";
import type { Driver, Series } from "../../../shared/types";
import { SERIES_ACCENT } from "../../../shared/types";
import { TeamBadge } from "../primitives";

/**
 * Shared furniture for the driver-information lower thirds: a black sponsor
 * tab riding above a solid teal bar, with the driver identity set as
 * light-first-name over bold-surname-in-team-colour.
 */

export const BAR_HEIGHT = 130;
export const SPONSOR_TAB_HEIGHT = 42;

/**
 * Black tab above the bar. The world feed carries a timing-partner logo here;
 * with no licensed artwork bundled we set the series and session instead —
 * pass `children` to drop in an <img> when rights allow.
 */
export function SponsorTab({
	series,
	label,
	children,
}: {
	series: Series;
	label?: string | null;
	children?: ReactNode;
}) {
	const accent = SERIES_ACCENT[series];
	return (
		<div
			style={{
				alignSelf: "flex-start",
				display: "flex",
				alignItems: "center",
				gap: 10,
				height: SPONSOR_TAB_HEIGHT,
				padding: "0 18px",
				background: SLAB_HEADER,
				fontFamily: FONT_BROADCAST,
			}}
		>
			{children ?? (
				<>
					<span
						style={{
							display: "inline-flex",
							alignItems: "baseline",
							fontStyle: "italic",
							fontWeight: 900,
							fontSize: 24,
							lineHeight: 1,
							letterSpacing: "-0.06em",
							color: "#fff",
						}}
					>
						{series.slice(0, 1)}
						<span style={{ color: accent }}>
							{series.slice(1) || "1"}
						</span>
					</span>
					{label && (
						<span
							style={{
								color: "#fff",
								fontSize: 17,
								fontWeight: 400,
								letterSpacing: "0.06em",
								textTransform: "uppercase",
							}}
						>
							{label}
						</span>
					)}
				</>
			)}
		</div>
	);
}

/** The teal slab the identity blocks sit on. */
export function Bar({
	children,
	width,
	style,
}: {
	children: ReactNode;
	width: number;
	style?: CSSProperties;
}) {
	return (
		<div
			style={{
				width,
				height: BAR_HEIGHT,
				background: SLAB_BODY,
				display: "flex",
				alignItems: "stretch",
				fontFamily: FONT_BROADCAST,
				position: "relative",
				overflow: "hidden",
				...style,
			}}
		>
			{children}
		</div>
	);
}

/** Large bare position numeral — no box, unlike the leaderboard. */
export function PositionNumeral({ position }: { position: number }) {
	return (
		<div
			style={{
				width: 84,
				flexShrink: 0,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				color: "#fff",
				fontSize: 50,
				fontWeight: 700,
				lineHeight: 1,
				fontVariantNumeric: "tabular-nums",
			}}
		>
			{position}
		</div>
	);
}

/** FIRST / SURNAME / TEAM stack. Mirrors for the right-hand driver. */
export function Identity({
	driver,
	mirrored = false,
}: {
	driver: Driver;
	mirrored?: boolean;
}) {
	const teamMark = (
		<TeamBadge colour={driver.teamColour} width={26} height={16} />
	);
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				alignItems: mirrored ? "flex-end" : "flex-start",
				gap: 4,
				minWidth: 0,
			}}
		>
			<span
				style={{
					color: "#fff",
					fontSize: 27,
					fontWeight: 400,
					lineHeight: 1,
					letterSpacing: "0.01em",
					whiteSpace: "nowrap",
				}}
			>
				{driver.firstName.toUpperCase()}
			</span>
			<span
				style={{
					color: driver.teamColour,
					fontSize: 44,
					fontWeight: 800,
					lineHeight: 1,
					letterSpacing: "0.005em",
					whiteSpace: "nowrap",
				}}
			>
				{driver.lastName.toUpperCase()}
			</span>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					flexDirection: mirrored ? "row-reverse" : "row",
				}}
			>
				{teamMark}
				<span
					style={{
						color: "#fff",
						fontSize: 24,
						fontWeight: 400,
						lineHeight: 1,
						letterSpacing: "0.01em",
						whiteSpace: "nowrap",
					}}
				>
					{driver.teamName.toUpperCase()}
				</span>
			</div>
		</div>
	);
}

/**
 * Car number set into a team-coloured wash with thin bracket rules — the
 * decorative end-cap on the single-driver card.
 */
export function CarNumberFlare({ driver }: { driver: Driver }) {
	const col = driver.teamColour;
	return (
		<div
			style={{
				width: 168,
				flexShrink: 0,
				position: "relative",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				background: `linear-gradient(100deg, transparent 0%, ${col}00 18%, ${col}59 100%)`,
			}}
		>
			{/* Bracket rules echoing the wash */}
			<svg
				width="168"
				height={BAR_HEIGHT}
				viewBox={`0 0 168 ${BAR_HEIGHT}`}
				aria-hidden="true"
				style={{ position: "absolute", inset: 0 }}
			>
				<title>decorative rules</title>
				<g
					fill="none"
					stroke={col}
					strokeOpacity="0.75"
					strokeWidth="2"
				>
					<path d={`M28 ${BAR_HEIGHT} L28 44 L72 12`} />
					<path d={`M120 12 L120 ${BAR_HEIGHT}`} />
					<path d={`M120 62 L152 62 L152 ${BAR_HEIGHT - 14}`} />
				</g>
			</svg>
			<span
				style={{
					position: "relative",
					color: col,
					fontSize: 76,
					fontWeight: 800,
					lineHeight: 1,
					fontVariantNumeric: "tabular-nums",
				}}
			>
				{driver.number}
			</span>
		</div>
	);
}

/** Thin vertical rule separating the centre readout from the driver blocks. */
export function Divider() {
	return (
		<div
			style={{
				width: 1,
				alignSelf: "stretch",
				margin: "22px 0",
				background: "rgba(255, 255, 255, 0.22)",
				flexShrink: 0,
			}}
		/>
	);
}

/** Sideways DRS label flanking the speed readouts on the battle card. */
export function DrsFlag({ driver }: { driver: Driver }) {
	const on = driver.drs === "active";
	return (
		<span
			style={{
				writingMode: "vertical-rl",
				transform: "rotate(180deg)",
				color: on ? "#39FF6A" : "rgba(255, 255, 255, 0.35)",
				fontSize: 17,
				fontWeight: 700,
				letterSpacing: "0.04em",
				alignSelf: "center",
				flexShrink: 0,
			}}
		>
			DRS
		</span>
	);
}

/** Stacked value over unit, used for the speed readouts. */
export function Readout({
	value,
	unit,
	valueSize = 34,
}: {
	value: ReactNode;
	unit: string;
	valueSize?: number;
}) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 5,
				flexShrink: 0,
			}}
		>
			<span
				style={{
					color: "#fff",
					fontSize: valueSize,
					fontWeight: 700,
					lineHeight: 1,
					fontVariantNumeric: "tabular-nums",
				}}
			>
				{value}
			</span>
			<span
				style={{
					color: "rgba(255, 255, 255, 0.6)",
					fontSize: 16,
					fontWeight: 400,
					lineHeight: 1,
					letterSpacing: "0.06em",
				}}
			>
				{unit}
			</span>
		</div>
	);
}
