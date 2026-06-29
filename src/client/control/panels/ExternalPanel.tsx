import { useState } from "react";
import type {
	AppState,
	DeepPartial,
	ExternalStatusData,
} from "../../shared/types";
import { AcPanel } from "./AcPanel";
import { LmuPanel } from "./LmuPanel";
import { OpenF1Panel } from "./OpenF1Panel";
import { UdpPanel } from "./UdpPanel";

export function ExternalPanel({
	state,
	send,
	external,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
	external: ExternalStatusData | null;
}) {
	const [tab, setTab] = useState("LMU");

	// Built-in connectors plus one tab per UDP game registered on the server
	const udpGames = external?.udp ?? [];
	const tabs = [
		{ id: "LMU", label: "LMU" },
		{ id: "AC", label: "AC" },
		{ id: "OpenF1", label: "OpenF1" },
		...udpGames.map((s) => ({
			id: `udp:${s.game.id}`,
			label: `${s.game.label} (UDP)`,
		})),
	];

	const activeUdp = tab.startsWith("udp:")
		? udpGames.find((s) => `udp:${s.game.id}` === tab)
		: undefined;

	return (
		<div>
			{/* Sub-tab bar */}
			<div
				style={{
					display: "flex",
					gap: 2,
					marginBottom: 14,
					borderBottom: "1px solid #1e1e1e",
					paddingBottom: 0,
					flexWrap: "wrap",
				}}
			>
				{tabs.map((t) => (
					<button
						type="button"
						key={t.id}
						onClick={() => setTab(t.id)}
						style={{
							padding: "7px 14px",
							border: "none",
							background: "none",
							borderBottom:
								tab === t.id
									? "2px solid #4488ff"
									: "2px solid transparent",
							color: tab === t.id ? "#4488ff" : "#555",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 10,
							fontWeight: 700,
							letterSpacing: "0.1em",
							cursor: "pointer",
							marginBottom: -1,
						}}
					>
						{t.label}
					</button>
				))}
			</div>

			{tab === "LMU" && (
				<LmuPanel
					state={state}
					send={send}
					status={external?.lmu ?? null}
				/>
			)}
			{tab === "AC" && <AcPanel status={external?.ac ?? null} />}
			{tab === "OpenF1" && (
				<OpenF1Panel
					state={state}
					send={send}
					serverStatus={external?.openf1 ?? null}
				/>
			)}
			{activeUdp && (
				<UdpPanel key={activeUdp.game.id} status={activeUdp} />
			)}
		</div>
	);
}
