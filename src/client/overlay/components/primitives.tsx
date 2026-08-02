import type { CSSProperties, ReactNode } from "react";
import {
	BORDER_DIM,
	BORDER_MID,
	CHIP_BG,
	FONT_BROADCAST,
	HEADER_GRAD,
	RADIUS_OUTER,
	SURFACE_GRAD,
	TEXT_DIM,
} from "../../shared/colours";

/**
 * Shared visual primitives for all overlay graphics — the timing tower design
 * language: translucent gradient panels, hairline borders, one inset colour
 * pill per row and position chips.
 */

/** Rounded translucent panel shell used by every overlay graphic. */
export function Panel({
	children,
	style,
}: {
	children: ReactNode;
	style?: CSSProperties;
}) {
	return (
		<div
			style={{
				fontFamily: FONT_BROADCAST,
				background: SURFACE_GRAD,
				border: `1px solid ${BORDER_MID}`,
				borderRadius: RADIUS_OUTER,
				overflow: "hidden",
				position: "relative",
				isolation: "isolate",
				...style,
			}}
		>
			{children}
		</div>
	);
}

/** Thin coloured strip along the top edge of a panel. */
export function AccentStrip({
	colour,
	height = 3,
}: {
	colour: string;
	height?: number;
}) {
	return <div style={{ height, width: "100%", background: colour }} />;
}

/** Lifted title bar — pairs with an AccentStrip above it. */
export function HeaderBar({
	children,
	style,
}: {
	children: ReactNode;
	style?: CSSProperties;
}) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 10,
				padding: "8px 12px",
				background: HEADER_GRAD,
				borderBottom: `1px solid ${BORDER_DIM}`,
				...style,
			}}
		>
			{children}
		</div>
	);
}

/** Uppercase tracked header label. */
export function HeaderLabel({
	children,
	colour = "#fff",
	style,
}: {
	children: ReactNode;
	colour?: string;
	style?: CSSProperties;
}) {
	return (
		<span
			style={{
				fontSize: 10,
				fontWeight: 800,
				color: colour,
				letterSpacing: "0.22em",
				textTransform: "uppercase",
				lineHeight: 1,
				...style,
			}}
		>
			{children}
		</span>
	);
}

/**
 * Single inset colour pill — class colour in multi-class sessions, team
 * colour otherwise. Exactly one stripe per row, never two.
 */
export function ColourPill({
	colour,
	width = 4,
	inset = 6,
}: {
	colour: string;
	width?: number;
	inset?: number;
}) {
	return (
		<div
			style={{
				width,
				alignSelf: "stretch",
				margin: `${inset}px 0 ${inset}px ${inset}px`,
				borderRadius: width / 2,
				background: colour,
				flexShrink: 0,
			}}
		/>
	);
}

/**
 * Solid team-colour mark, sized by its caller. Used where a full ColourPill
 * would be too tall — beside a team name on the lower third, for instance.
 */
export function TeamBadge({
	colour,
	width = 26,
	height = 16,
}: {
	colour: string;
	width?: number;
	height?: number;
}) {
	return (
		<span
			style={{
				display: "block",
				width,
				height,
				borderRadius: 2,
				background: colour,
				flexShrink: 0,
			}}
		/>
	);
}

/** Position chip — white box for the leader, subtle box for the rest. */
export function PositionChip({
	position,
	faded = false,
	size = 22,
	background,
	color,
}: {
	position: number;
	faded?: boolean;
	size?: number;
	background?: string;
	color?: string;
}) {
	const isLeader = position === 1 && !faded;
	return (
		<div
			style={{
				width: size,
				height: size,
				borderRadius: Math.max(4, Math.round(size * 0.18)),
				flexShrink: 0,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				background: background ?? (isLeader ? "#fff" : CHIP_BG),
				color:
					color ?? (isLeader ? "#0a0a10" : faded ? TEXT_DIM : "#fff"),
				fontSize: Math.round(size * 0.6),
				fontWeight: 800,
				letterSpacing: "-0.03em",
				fontVariantNumeric: "tabular-nums",
			}}
		>
			{position}
		</div>
	);
}
