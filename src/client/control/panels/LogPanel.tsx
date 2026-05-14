import { useCallback, useEffect, useRef, useState } from "react";
import type { ServerMessage } from "../../shared/types";

interface LogEntry {
	id: number;
	ts: number;
	type: string;
	summary: string;
	full: string;
}

let counter = 0;

function summarise(msg: ServerMessage): string {
	switch (msg.type) {
		case "state":
			return `Full state — ${msg.data.drivers.length} drivers`;
		case "patch":
			return `Patch — keys: ${Object.keys(msg.data).join(", ")}`;
		case "event":
			return `Event: ${msg.data.kind}`;
		case "replay":
			return `Replay: active=${msg.data.active}`;
		default:
			return JSON.stringify(msg).slice(0, 80);
	}
}

export function LogPanel({
	subscribe,
}: {
	subscribe: (fn: (msg: ServerMessage) => void) => () => void;
}) {
	const [entries, setEntries] = useState<LogEntry[]>([]);
	const [paused, setPaused] = useState(false);
	const [filter, setFilter] = useState<string>("");
	const [expanded, setExpanded] = useState<number | null>(null);
	const bottomRef = useRef<HTMLDivElement>(null);
	const pausedRef = useRef(false);
	pausedRef.current = paused;

	const handleMessage = useCallback((msg: ServerMessage) => {
		if (pausedRef.current) return;
		const entry: LogEntry = {
			id: ++counter,
			ts: Date.now(),
			type: msg.type,
			summary: summarise(msg),
			full: JSON.stringify(msg, null, 2),
		};
		setEntries((prev) => [...prev.slice(-199), entry]);
	}, []);

	useEffect(() => subscribe(handleMessage), [subscribe, handleMessage]);

	useEffect(() => {
		if (!paused) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [paused]);

	const filtered = filter
		? entries.filter(
				(e) => e.type.includes(filter) || e.summary.includes(filter),
			)
		: entries;

	const TYPE_COLOUR: Record<string, string> = {
		state: "#4477ff",
		patch: "#00C853",
		event: "#FF8800",
		replay: "#BF00FF",
	};

	function fmt(ts: number): string {
		const d = new Date(ts);
		return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}.${d.getMilliseconds().toString().padStart(3, "0")}`;
	}

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				height: "calc(100vh - 120px)",
			}}
		>
			{/* Toolbar */}
			<div
				style={{
					display: "flex",
					gap: 8,
					alignItems: "center",
					marginBottom: 10,
					padding: "8px 14px",
					background: "#181818",
					borderRadius: 8,
					border: "1px solid #272727",
				}}
			>
				<button
					type="button"
					style={{
						padding: "5px 12px",
						border: "none",
						borderRadius: 4,
						background: paused ? "#2a1a1a" : "#1a2a1a",
						color: paused ? "#FF8800" : "#00C853",
						fontFamily: "Titillium Web, Arial, sans-serif",
						fontSize: 11,
						fontWeight: 700,
						cursor: "pointer",
					}}
					onClick={() => setPaused((x) => !x)}
				>
					{paused ? "▶ RESUME" : "⏸ PAUSE"}
				</button>
				<input
					style={{
						background: "#1e1e1e",
						border: "1px solid #333",
						borderRadius: 4,
						color: "#ddd",
						fontSize: 11,
						padding: "5px 8px",
						fontFamily: "Titillium Web, Arial, sans-serif",
						outline: "none",
						flex: 1,
					}}
					value={filter}
					onChange={(e) => setFilter(e.target.value)}
					placeholder="Filter by type or content…"
				/>
				<span style={{ fontSize: 10, color: "#555" }}>
					{filtered.length} msgs
				</span>
				<button
					type="button"
					style={{
						padding: "5px 10px",
						border: "none",
						borderRadius: 4,
						background: "#2a1a1a",
						color: "#ff6666",
						fontFamily: "Titillium Web, Arial, sans-serif",
						fontSize: 11,
						fontWeight: 700,
						cursor: "pointer",
					}}
					onClick={() => setEntries([])}
				>
					CLR
				</button>
			</div>

			{/* Log list */}
			<div
				style={{
					flex: 1,
					overflowY: "auto",
					background: "#0f0f0f",
					borderRadius: 8,
					border: "1px solid #1a1a1a",
					fontFamily: "monospace",
				}}
			>
				{filtered.map((e) => (
					<div key={e.id}>
						<button
							type="button"
							style={{
								display: "flex",
								gap: 10,
								alignItems: "baseline",
								padding: "4px 12px",
								cursor: "pointer",
								background:
									expanded === e.id
										? "#1a1a1a"
										: "transparent",
								width: "100%",
								border: "none",
								borderBottom: "1px solid #161616",
								color: "inherit",
								fontFamily: "inherit",
								textAlign: "left",
							}}
							onClick={() =>
								setExpanded(expanded === e.id ? null : e.id)
							}
						>
							<span
								style={{
									color: "#555",
									fontSize: 10,
									flexShrink: 0,
								}}
							>
								{fmt(e.ts)}
							</span>
							<span
								style={{
									color: TYPE_COLOUR[e.type] ?? "#888",
									fontSize: 10,
									fontWeight: 700,
									flexShrink: 0,
									width: 50,
								}}
							>
								{e.type}
							</span>
							<span
								style={{
									fontSize: 11,
									color: "#bbb",
									overflow: "hidden",
									whiteSpace: "nowrap",
									textOverflow: "ellipsis",
								}}
							>
								{e.summary}
							</span>
						</button>
						{expanded === e.id && (
							<pre
								style={{
									margin: 0,
									padding: "8px 12px",
									background: "#141414",
									fontSize: 10,
									color: "#aaa",
									overflowX: "auto",
									borderBottom: "1px solid #1a1a1a",
								}}
							>
								{e.full}
							</pre>
						)}
					</div>
				))}
				<div ref={bottomRef} />
			</div>
		</div>
	);
}
