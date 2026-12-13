import type { ComponentType } from "react";
import type { AppState } from "../../shared/types";
import type { ReplayPhase } from "../components/Replay/ReplayBanner";
import type { QueuedEvent } from "../hooks/useGraphicEvents";

export interface OverlayProps {
	state: AppState;
	eventQueue: QueuedEvent[];
	replayPhase: ReplayPhase;
}

export type OverlayComponent = ComponentType<OverlayProps>;
