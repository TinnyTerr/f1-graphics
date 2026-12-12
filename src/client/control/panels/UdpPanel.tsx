// Pure type file — safe to import in browser bundle
import type { UdpStatus } from "../../../server/external/udp-types";
import { useServerField } from "../useServerField";

const inp: React.CSSProperties = {
	background: "#1e1e1e",
	border: "1px solid #333",
	borderRadius: 4,
	color: "#ddd",
	fontSize: 12,
	padding: "5px 8px",
	fontFamily: "Titillium Web, Arial, sans-serif",
	outline: "none",
	boxSizing: "border-box",
};

const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): React.CSSProperties => ({
	padding: "7px 13px",
	border: "none",
	borderRadius: 5,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: "Titillium Web, Arial, sans-serif",
	fontSize: 12,
	fontWeight: 700,
	letterSpacing: "0.06em",
	cursor: "pointer",
});

function Panel({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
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
					fontSize: 10,
					fontWeight: 700,
					letterSpacing: "0.12em",
					color: "#555",
					marginBottom: 10,
					textTransform: "uppercase",
				}}
			>
				{title}
			</div>
			{children}
		</div>
	);
}

const headers = { "Content-Type": "application/json" };

async function apiPost(path: string, body?: unknown) {
	return fetch(`/api${path}`, {
		method: "POST",
		headers,
		body: body !== undefined ? JSON.stringify(body) : undefined,
	});
}
async function apiPatch(path: string, body: unknown) {
	return fetch(`/api${path}`, {
		method: "PATCH",
		headers,
		body: JSON.stringify(body),
	});
}

/**
 * Control panel for one UDP game connector. One instance is rendered per
 * game registered in src/server/external/udp-games.ts — the tab and this
 * panel appear automatically; status arrives over the main WebSocket.
 */
export function UdpPanel({ status }: { status: UdpStatus }) {
	const base = `/external/udp/${status.game.id}`;
	// Backed by the server config rather than a one-shot copy of it, so a
	// restart or another operator window is reflected here instead of the
	// fields quietly showing whatever they were seeded with on mount.
	const port = useServerField(status.config.port);
	const address = useServerField(status.config.address);

	async function handleStart() {
		await apiPost(`${base}/start`, {
			port: port.value,
			address: address.value,
		});
		port.commit();
		address.commit();
	}

	async function handleStop() {
		await apiPost(`${base}/stop`);
	}

	async function handleAutoApplyToggle() {
		await apiPatch(`${base}/config`, {
			autoApply: !status.config.autoApply,
		});
	}

	const listening = status.listening;
	const lastPacket = status.lastPacketAt
		? new Date(status.lastPacketAt).toLocaleTimeString()
		: "—";

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 12,
				maxHeight: "calc(100vh - 140px)",
				overflowY: "auto",
			}}
		>
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				{/* Connection */}
				<Panel title={`${status.game.label} — UDP Socket`}>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							{!listening ? (
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={handleStart}
								>
									LISTEN
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={handleStop}
								>
									STOP
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: listening ? "#00C853" : "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: listening ? "#00C853" : "#555",
								}}
							>
								{listening ? "LISTENING" : "CLOSED"}
							</span>
						</div>

						<div
							style={{
								borderTop: "1px solid #1e1e1e",
								paddingTop: 8,
								display: "flex",
								flexDirection: "column",
								gap: 6,
							}}
						>
							<label style={{ fontSize: 10, color: "#555" }}>
								PORT
								<div
									style={{
										fontSize: 9,
										color: "#333",
										marginBottom: 3,
									}}
								>
									{status.game.label} default:{" "}
									{status.game.defaultPort}
								</div>
								<input
									style={{
										...inp,
										width: "100%",
										marginTop: 3,
									}}
									type="number"
									min={1024}
									max={65535}
									value={port.value}
									onChange={(e) =>
										port.set(Number(e.target.value))
									}
									disabled={listening}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								BIND ADDRESS
								<div
									style={{
										fontSize: 9,
										color: "#333",
										marginBottom: 3,
									}}
								>
									0.0.0.0 = all interfaces
								</div>
								<input
									style={{
										...inp,
										width: "100%",
										marginTop: 3,
									}}
									value={address.value}
									onChange={(e) =>
										address.set(e.target.value)
									}
									disabled={listening}
									spellCheck={false}
								/>
							</label>
						</div>
					</div>
				</Panel>

				{/* Stats */}
				<Panel title="UDP State">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 6,
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								marginBottom: 4,
							}}
						>
							<span style={{ fontSize: 11, color: "#555" }}>
								AUTO-APPLY TO STATE
							</span>
							<button
								type="button"
								style={btn(
									status.config.autoApply,
									"#1a1a1a",
									"#00C853",
								)}
								onClick={handleAutoApplyToggle}
							>
								{status.config.autoApply ? "ON" : "OFF"}
							</button>
						</div>
						<div
							style={{
								fontSize: 11,
								color: "#444",
								borderTop: "1px solid #1e1e1e",
								paddingTop: 6,
								display: "flex",
								flexDirection: "column",
								gap: 2,
							}}
						>
							<div>
								Packets received:{" "}
								<span style={{ color: "#aaa" }}>
									{status.packetsReceived}
								</span>
							</div>
							<div>
								Last packet:{" "}
								<span style={{ color: "#aaa" }}>
									{lastPacket}
								</span>
							</div>
						</div>
					</div>
				</Panel>
			</div>

			{/* Developer note */}
			<Panel title="Extend — Parse This Game's Packets">
				<div
					style={{
						fontSize: 11,
						color: "#444",
						lineHeight: 1.7,
						display: "flex",
						flexDirection: "column",
						gap: 4,
					}}
				>
					<div>
						This game uses the template connector, which counts
						packets but doesn't parse them. To process telemetry,
						extend{" "}
						<span style={{ color: "#aaa" }}>UdpConnector</span>,
						override{" "}
						<span style={{ color: "#aaa" }}>handlePacket()</span>,
						and register it in the game registry — this tab is
						generated from it.
					</div>
					<div
						style={{
							color: "#333",
							fontFamily: "monospace",
							fontSize: 10,
						}}
					>
						src/server/external/udp-games.ts
					</div>
					<div style={{ color: "#333" }}>
						Call{" "}
						<span style={{ color: "#555" }}>
							this.applyPatch(&#123;...&#125;)
						</span>{" "}
						with parsed state to push data to the overlay in real
						time.
					</div>
				</div>
			</Panel>
		</div>
	);
}
