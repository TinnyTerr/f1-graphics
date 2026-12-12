import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import { FONT_BROADCAST } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";

// ── Flag colours ──────────────────────────────────────────────────────────────

const FLAG_COLOR: Record<string, string> = {
	green: "#ffffff",
	yellow: "#ffd700",
	fcy: "#ffd700",
	vsc: "#ffd700",
	vsc_ending: "#ffd700",
	safety_car: "#ffd700",
	safety_car_ending: "#ffd700",
	red: "#e8002d",
	chequered: "#cccccc",
};
const TRACK_BASE = "#2a2a2a";
const SECTOR_DEFAULT = "#555555";

function flagColor(f: string | undefined): string {
	if (!f) return SECTOR_DEFAULT;
	return FLAG_COLOR[f] ?? SECTOR_DEFAULT;
}

// ── SVG parsing ───────────────────────────────────────────────────────────────

interface ParsedTrack {
	pathD: string;
	viewBox: string;
	nativeWidth: number;
	nativeHeight: number;
	strokeWidth: number;
	totalLength: number;
}

function parseTrackSvg(svgContent: string): ParsedTrack | null {
	try {
		const parser = new DOMParser();
		const doc = parser.parseFromString(svgContent, "image/svg+xml");
		const svgEl = doc.documentElement;
		if (svgEl.querySelector("parsererror")) return null;

		const path = svgEl.querySelector("path");
		if (!path) return null;
		const d = path.getAttribute("d") ?? "";
		if (!d) return null;

		const rawViewBox = svgEl.getAttribute("viewBox");
		const vbParts = rawViewBox
			?.trim()
			.split(/[\s,]+/)
			.map(Number);
		const vbW =
			vbParts &&
			vbParts.length === 4 &&
			Number.isFinite(vbParts[2]) &&
			(vbParts[2] ?? 0) > 0
				? (vbParts[2] ?? 500)
				: 500;
		const vbH =
			vbParts &&
			vbParts.length === 4 &&
			Number.isFinite(vbParts[3]) &&
			(vbParts[3] ?? 0) > 0
				? (vbParts[3] ?? 500)
				: 500;

		const parseDim = (attr: string | null, fallback: number): number => {
			if (!attr || attr.trim().endsWith("%")) return fallback;
			const n = Number.parseFloat(attr);
			return Number.isFinite(n) && n > 0 ? n : fallback;
		};
		const nw = parseDim(svgEl.getAttribute("width"), vbW);
		const nh = parseDim(svgEl.getAttribute("height"), vbH);
		const viewBox = rawViewBox ?? `0 0 ${nw} ${nh}`;

		const styleStr = path.getAttribute("style") ?? "";
		const swMatch = styleStr.match(/stroke-width:\s*([\d.]+)/);
		const parsedSw = Number.parseFloat(
			swMatch?.[1] ?? path.getAttribute("stroke-width") ?? "20",
		);
		const strokeWidth =
			Number.isFinite(parsedSw) && parsedSw > 0 ? parsedSw : 20;

		// Measure length via a temporary hidden DOM insertion
		const tmpSvg = document.createElementNS(
			"http://www.w3.org/2000/svg",
			"svg",
		);
		const tmpPath = document.createElementNS(
			"http://www.w3.org/2000/svg",
			"path",
		) as SVGPathElement;
		tmpPath.setAttribute("d", d);
		tmpSvg.style.cssText =
			"position:absolute;visibility:hidden;pointer-events:none;width:0;height:0";
		tmpSvg.appendChild(tmpPath);
		document.body.appendChild(tmpSvg);
		let totalLength: number;
		try {
			totalLength = tmpPath.getTotalLength();
		} finally {
			tmpSvg.remove();
		}
		if (!Number.isFinite(totalLength) || totalLength <= 0) return null;

		return {
			pathD: d,
			viewBox,
			nativeWidth: nw,
			nativeHeight: nh,
			strokeWidth,
			totalLength,
		};
	} catch {
		return null;
	}
}

// ── Sector dash params ────────────────────────────────────────────────────────

interface SectorProps {
	color: string;
	dasharray: string;
	dashoffset: number;
}

// Small overlap prevents hairline gaps at sector boundaries caused by
// floating-point imprecision in the dash length calculation.
const SECTOR_OVERLAP = 2;

function buildSectorProps(
	flags: string[],
	totalLength: number,
	offset: number,
): SectorProps[] {
	if (flags.length === 0) return [];
	const n = flags.length;
	const segLen = totalLength / n;
	// Rotate the flags array so the sector at `offset` is physically first
	const rotated =
		offset === 0
			? flags
			: [...flags.slice(offset % n), ...flags.slice(0, offset % n)];
	return rotated.map((flag, i) => ({
		color: flagColor(flag),
		// Extend each dash by SECTOR_OVERLAP to bleed into the next, eliminating gaps
		dasharray: `${segLen + SECTOR_OVERLAP} ${Math.max(0, totalLength - segLen - SECTOR_OVERLAP)}`,
		dashoffset: i === 0 ? 0 : totalLength - i * segLen,
	}));
}

// ── Driver dot ────────────────────────────────────────────────────────────────

interface DotInfo {
	code: string;
	color: string;
	x: number;
	y: number;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function TrackMap({
	svgContent,
	miniSectorFlags,
	sectorOffset,
	driverPositions,
	drivers,
	showDots,
	showCodes,
	displaySize,
	visible,
}: {
	svgContent: string;
	miniSectorFlags: string[];
	sectorOffset: number;
	driverPositions: Record<string, number>;
	drivers: Driver[];
	showDots: boolean;
	showCodes: boolean;
	displaySize: number;
	visible: boolean;
}) {
	const parsed = useMemo(() => parseTrackSvg(svgContent), [svgContent]);

	const sectorProps = useMemo(
		() =>
			parsed
				? buildSectorProps(
						miniSectorFlags,
						parsed.totalLength,
						sectorOffset,
					)
				: [],
		[parsed, miniSectorFlags, sectorOffset],
	);

	const driverByCode = useMemo(() => {
		const map = new Map<string, Driver>();
		for (const d of drivers) map.set(d.code, d);
		return map;
	}, [drivers]);

	// Path ref for getPointAtLength calls
	const pathRef = useRef<SVGPathElement>(null);
	const [dots, setDots] = useState<DotInfo[]>([]);

	useEffect(() => {
		if (!pathRef.current || !parsed || !showDots) {
			setDots([]);
			return;
		}
		const el = pathRef.current;
		const next: DotInfo[] = [];
		for (const [code, frac] of Object.entries(driverPositions)) {
			if (!Number.isFinite(frac)) continue;
			const driver = driverByCode.get(code);
			if (!driver) continue;
			const pt = el.getPointAtLength(
				Math.min(Math.max(frac, 0), 1) * parsed.totalLength,
			);
			next.push({ code, color: driver.teamColour, x: pt.x, y: pt.y });
		}
		setDots(next);
	}, [parsed, driverPositions, driverByCode, showDots]);

	if (!parsed) return null;

	// Scale displayed size while keeping the path's native aspect ratio
	const scale =
		displaySize / Math.max(parsed.nativeWidth, parsed.nativeHeight);
	const dispW = parsed.nativeWidth * scale;
	const dispH = parsed.nativeHeight * scale;

	// Stroke width in SVG units — thinner than the source SVG
	const sw = parsed.strokeWidth * 0.55;
	// Dot/label sizes in SVG units so they scale with the map
	const dotR = parsed.strokeWidth * 0.9;
	const labelSize = parsed.strokeWidth * 1.4;
	const labelOffset = dotR + parsed.strokeWidth * 0.7;

	return (
		<motion.div
			style={{ pointerEvents: "none" }}
			initial={{ opacity: 0, scale: 0.92 }}
			animate={
				visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.92 }
			}
			transition={SPRING.snappy}
		>
			<svg
				role="img"
				aria-label="Track map"
				viewBox={parsed.viewBox}
				width={dispW}
				height={dispH}
				style={{ display: "block", overflow: "visible" }}
			>
				<title>Track map</title>
				{/* ── Base track (dark) ── */}
				<path
					ref={pathRef}
					d={parsed.pathD}
					style={{
						fill: "none",
						stroke: TRACK_BASE,
						strokeWidth: sw,
						strokeLinejoin: "round",
					}}
				/>

				{/* ── Per-sector colour overlays ── */}
				{sectorProps.map((s, i) => (
					<path
						// biome-ignore lint/suspicious/noArrayIndexKey: positionally stable
						key={i}
						d={parsed.pathD}
						style={{
							fill: "none",
							stroke: s.color,
							strokeWidth: sw,
							strokeLinejoin: "round",
							strokeLinecap: "butt",
							strokeDasharray: s.dasharray,
							strokeDashoffset: s.dashoffset,
							transition: "stroke 0.35s ease",
						}}
					/>
				))}

				{/* ── Driver dots ── */}
				{dots.map((dot) => (
					<g
						key={dot.code}
						style={{
							transform: `translate(${dot.x}px, ${dot.y}px)`,
							transition: "transform 0.4s ease",
						}}
					>
						{/* Drop shadow */}
						<circle cx={0} cy={0} r={dotR + 1.5} fill="#050507" />
						{/* Team colour dot */}
						<circle cx={0} cy={0} r={dotR} fill={dot.color} />
						{/* Three-letter code */}
						{showCodes && (
							<text
								x={0}
								y={-labelOffset}
								textAnchor="middle"
								style={{
									fill: "#fff",
									fontSize: labelSize,
									fontWeight: 800,
									fontFamily: FONT_BROADCAST,
									letterSpacing: "0.04em",
									paintOrder: "stroke",
									stroke: "#050507",
									strokeWidth: labelSize * 0.3,
								}}
							>
								{dot.code}
							</text>
						)}
					</g>
				))}
			</svg>
		</motion.div>
	);
}
