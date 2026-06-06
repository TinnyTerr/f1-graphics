import { useState } from "react";
import type { AppState, DeepPartial } from "../../shared/types";
import { LmuPanel } from "./LmuPanel";
import { OpenF1Panel } from "./OpenF1Panel";
import { UdpPanel } from "./UdpPanel";

const EXTERNAL_TABS = ["LMU", "OpenF1", "UDP"] as const;
type ExternalTab = (typeof EXTERNAL_TABS)[number];

export function ExternalPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [tab, setTab] = useState<ExternalTab>("LMU");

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
				}}
			>
				{EXTERNAL_TABS.map((t) => (
					<button
						type="button"
						key={t}
						onClick={() => setTab(t)}
						style={{
							padding: "7px 14px",
							border: "none",
							background: "none",
							borderBottom:
								tab === t ? "2px solid #4488ff" : "2px solid transparent",
							color: tab === t ? "#4488ff" : "#555",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 10,
							fontWeight: 700,
							letterSpacing: "0.1em",
							cursor: "pointer",
							marginBottom: -1,
						}}
					>
						{t}
					</button>
				))}
			</div>

			{tab === "LMU" && <LmuPanel state={state} send={send} />}
			{tab === "OpenF1" && <OpenF1Panel state={state} send={send} />}
			{tab === "UDP" && <UdpPanel state={state} send={send} />}
		</div>
	);
}
