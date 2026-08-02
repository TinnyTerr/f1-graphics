/**
 * Shared control-panel widgets.
 *
 * Every panel used to carry its own near-identical `inp` / `btn` / `Panel`
 * literals, so the same control looked slightly different depending on which
 * tab it lived on. These are the one definition; panels compose them.
 */

import type { CSSProperties, ReactNode } from "react";

export const FONT = "Titillium Web, Arial, sans-serif";

export const inp: CSSProperties = {
	background: "#1e1e1e",
	border: "1px solid #333",
	borderRadius: 4,
	color: "#ddd",
	fontSize: 12,
	padding: "5px 8px",
	fontFamily: FONT,
	outline: "none",
	boxSizing: "border-box",
};

export const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): CSSProperties => ({
	padding: "7px 13px",
	border: "none",
	borderRadius: 5,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: FONT,
	fontSize: 12,
	fontWeight: 700,
	letterSpacing: "0.06em",
	cursor: "pointer",
});

/** Compact variant for dense rows of choices. */
export const btnSmall = (
	active: boolean,
	bg = "#1a1a1a",
	activeBg = "#fff",
): CSSProperties => ({
	...btn(active, bg, activeBg),
	padding: "4px 9px",
	fontSize: 10,
});

export function Panel({
	title,
	right,
	children,
}: {
	title: string;
	right?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div
			style={{
				background: "#181818",
				borderRadius: 8,
				padding: "12px 14px",
				border: "1px solid #272727",
			}}
		>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
					marginBottom: 10,
				}}
			>
				<div
					style={{
						fontSize: 10,
						fontWeight: 700,
						letterSpacing: "0.12em",
						color: "#555",
						textTransform: "uppercase",
					}}
				>
					{title}
				</div>
				{right}
			</div>
			{children}
		</div>
	);
}

export function Row({ children }: { children: ReactNode }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				flexWrap: "wrap",
			}}
		>
			{children}
		</div>
	);
}

export function Label({
	children,
	width = 118,
}: {
	children: ReactNode;
	width?: number;
}) {
	return (
		<span
			style={{
				fontSize: 11,
				color: "#777",
				minWidth: width,
				flexShrink: 0,
			}}
		>
			{children}
		</span>
	);
}

export function Hint({ children }: { children: ReactNode }) {
	return <span style={{ fontSize: 11, color: "#555" }}>{children}</span>;
}

/** One-of picker. Options are compared by value, so any union type works. */
export function Segmented<T extends string>({
	value,
	options,
	onChange,
	activeBg = "#4477ff",
	small = false,
}: {
	value: T;
	options: { value: T; label: string; title?: string }[];
	onChange: (v: T) => void;
	activeBg?: string;
	small?: boolean;
}) {
	const style = small ? btnSmall : btn;
	return (
		<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
			{options.map((o) => (
				<button
					type="button"
					key={o.value}
					title={o.title}
					style={style(value === o.value, "#1a1a1a", activeBg)}
					onClick={() => onChange(o.value)}
				>
					{o.label}
				</button>
			))}
		</div>
	);
}

/** ON/OFF switch with its own label — the panels' most repeated widget. */
export function Toggle({
	label,
	value,
	onChange,
	activeBg = "#00C853",
	hint,
}: {
	label: string;
	value: boolean;
	onChange: (v: boolean) => void;
	activeBg?: string;
	hint?: string;
}) {
	return (
		<Row>
			<Label>{label}</Label>
			<button
				type="button"
				style={btn(value, "#1a1a1a", activeBg)}
				onClick={() => onChange(!value)}
			>
				{value ? "ON" : "OFF"}
			</button>
			{hint && <Hint>{hint}</Hint>}
		</Row>
	);
}

export function NumberField({
	value,
	onChange,
	min,
	max,
	step,
	width = 70,
	title,
}: {
	value: number;
	onChange: (v: number) => void;
	min?: number;
	max?: number;
	step?: number;
	width?: number;
	title?: string;
}) {
	return (
		<input
			type="number"
			style={{ ...inp, width }}
			min={min}
			max={max}
			step={step}
			title={title}
			value={value}
			onChange={(e) => {
				const n = Number(e.target.value);
				if (Number.isFinite(n)) onChange(n);
			}}
		/>
	);
}

/** Driver-code chips — the selection idiom used by every builder panel. */
export function DriverChip({
	label,
	colour,
	selected,
	staged = false,
	onClick,
}: {
	label: string;
	colour: string;
	selected: boolean;
	staged?: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			style={{
				padding: "4px 9px",
				border: staged
					? `1px dashed ${colour}`
					: selected
						? `1px solid ${colour}`
						: "1px solid #2a2a2a",
				borderRadius: 4,
				background: staged
					? `${colour}11`
					: selected
						? `${colour}22`
						: "#1a1a1a",
				color: selected || staged ? "#fff" : "#888",
				fontFamily: FONT,
				fontSize: 11,
				fontWeight: 700,
				cursor: "pointer",
			}}
			onClick={onClick}
		>
			{label}
		</button>
	);
}
