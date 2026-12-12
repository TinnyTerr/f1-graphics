/**
 * Crisp broadcast SVG icons for the 2021 F1 era graphics.
 * All icons are inline SVGs sized to exact pixel proportions so they stay
 * razor-sharp at 1080p and in transparent offline video renders.
 */

/** Crossed racing flags icon used in 2021 flag headers and SC race-control banners. */
export function CrossedFlagsIcon({
	color = "#050507",
	size = 22,
}: {
	color?: string;
	size?: number;
}) {
	return (
		<svg
			width={size}
			height={Math.round(size * 0.72)}
			viewBox="0 0 28 20"
			fill="none"
			aria-hidden="true"
			style={{ display: "block", flexShrink: 0 }}
		>
			{/* Left pole + flag waving left */}
			<line
				x1="15.5"
				y1="17.5"
				x2="9.5"
				y2="3"
				stroke={color}
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
			<path
				d="M9.8 3.6 C6.5 2.4, 4.2 5.4, 1.5 4.5 L3.8 11.4 C6.5 12.2, 8.8 9.2, 12.1 10.3 Z"
				fill={color}
			/>
			{/* Right pole + flag waving right */}
			<line
				x1="12.5"
				y1="17.5"
				x2="18.5"
				y2="3"
				stroke={color}
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
			<path
				d="M18.2 3.6 C21.5 2.4, 23.8 5.4, 26.5 4.5 L24.2 11.4 C21.5 12.2, 19.2 9.2, 15.9 10.3 Z"
				fill={color}
			/>
		</svg>
	);
}

/** Safety Car side silhouette used in 2021 SC and SC ENDING headers. */
export function SafetyCarIcon({
	color = "#050507",
	width = 46,
}: {
	color?: string;
	width?: number;
}) {
	return (
		<svg
			width={width}
			height={Math.round(width * 0.36)}
			viewBox="0 0 56 20"
			fill="none"
			aria-hidden="true"
			style={{ display: "block", flexShrink: 0 }}
		>
			{/* Roof light bar */}
			<rect x="24" y="2.5" width="7" height="2" rx="0.8" fill={color} />
			{/* Body silhouette */}
			<path
				d="M4 13.5 L6 9.5 L15 8.2 L23 4.8 L36 4.8 L44 8.5 L51.5 9.8 L52.5 13.5 L47.5 13.5 A4.2 4.2 0 0 0 39.5 13.5 L17.5 13.5 A4.2 4.2 0 0 0 9.5 13.5 Z"
				fill={color}
			/>
			{/* Front & rear wheels */}
			<circle cx="13.5" cy="14" r="3.2" fill={color} />
			<circle cx="43.5" cy="14" r="3.2" fill={color} />
			{/* Subtle wheel centres */}
			<circle cx="13.5" cy="14" r="1.2" fill="rgba(255,255,255,0.22)" />
			<circle cx="43.5" cy="14" r="1.2" fill="rgba(255,255,255,0.22)" />
		</svg>
	);
}

/** Oval governing-body badge (replaces licensed FIA crest cleanly in 2021 style). */
export function GoverningBadge({
	color = "#050507",
	label = "FIA",
	width = 28,
}: {
	color?: string;
	label?: string;
	width?: number;
}) {
	return (
		<svg
			width={width}
			height={Math.round(width * 0.68)}
			viewBox="0 0 34 23"
			fill="none"
			aria-hidden="true"
			style={{ display: "block", flexShrink: 0 }}
		>
			<ellipse
				cx="17"
				cy="11.5"
				rx="15.2"
				ry="9.8"
				stroke={color}
				strokeWidth="1.6"
			/>
			<text
				x="17"
				y="15"
				textAnchor="middle"
				fill={color}
				fontSize="9.5"
				fontWeight="900"
				fontFamily="'Titillium Web', Arial, sans-serif"
				letterSpacing="0.04em"
			>
				{label}
			</text>
		</svg>
	);
}

/** Iconic stopwatch icon (purple on black in initial top-bar state, white on purple in final/tower state). */
export function StopwatchIcon({
	size = 16,
	color = "#fff",
}: {
	size?: number;
	color?: string;
}) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 20 20"
			fill="none"
			aria-hidden="true"
			style={{ display: "block" }}
		>
			{/* Top button */}
			<rect
				x="8.2"
				y="1.4"
				width="3.6"
				height="1.8"
				rx="0.6"
				fill={color}
			/>
			<line
				x1="10"
				y1="3.2"
				x2="10"
				y2="4.8"
				stroke={color}
				strokeWidth="1.6"
			/>
			{/* Side pusher */}
			<line
				x1="15.2"
				y1="5.2"
				x2="16.6"
				y2="3.8"
				stroke={color}
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
			{/* Dial ring */}
			<circle
				cx="10"
				cy="11.5"
				r="6.2"
				stroke={color}
				strokeWidth="1.8"
			/>
			{/* Hand */}
			<line
				x1="10"
				y1="11.5"
				x2="13.2"
				y2="8.6"
				stroke={color}
				strokeWidth="1.8"
				strokeLinecap="round"
			/>
			<circle cx="10" cy="11.5" r="1.1" fill={color} />
		</svg>
	);
}

/** Vertical double-headed arrow used in 2021 2-car / 3-car battle gap panels. */
export function VerticalGapArrowIcon({
	color = "rgba(255,255,255,0.75)",
	height = 30,
}: {
	color?: string;
	height?: number;
}) {
	return (
		<svg
			width="12"
			height={height}
			viewBox="0 0 12 32"
			fill="none"
			aria-hidden="true"
			style={{ display: "block", flexShrink: 0 }}
		>
			<line
				x1="6"
				y1="3"
				x2="6"
				y2="29"
				stroke={color}
				strokeWidth="1.5"
			/>
			<path
				d="M2.2 6.8 L6 2.5 L9.8 6.8"
				stroke={color}
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<path
				d="M2.2 25.2 L6 29.5 L9.8 25.2"
				stroke={color}
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

/** Crisp chevron up/down for GAINED/LOST mode (matches 2021 green ^ and yellow v). */
export function PosChevron({
	dir,
	color,
}: {
	dir: "up" | "down";
	color: string;
}) {
	return (
		<svg
			width="10"
			height="7"
			viewBox="0 0 10 7"
			fill="none"
			aria-hidden="true"
			style={{ display: "block", flexShrink: 0 }}
		>
			<path
				d={
					dir === "up"
						? "M1.2 5.6 L5 1.5 L8.8 5.6"
						: "M1.2 1.4 L5 5.5 L8.8 1.4"
				}
				stroke={color}
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

/** Ordinal suffix helper ("1st", "2nd", "3rd", "6th") for BATTLE FOR nth. */
export function ordinal(n: number): string {
	const mod100 = n % 100;
	if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
	switch (n % 10) {
		case 1:
			return `${n}st`;
		case 2:
			return `${n}nd`;
		case 3:
			return `${n}rd`;
		default:
			return `${n}th`;
	}
}
