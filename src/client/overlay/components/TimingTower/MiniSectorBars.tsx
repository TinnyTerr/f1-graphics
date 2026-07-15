import { SECTOR_COLOUR } from "../../../shared/colours";
import type { SectorTime } from "../../../shared/types";

export function MiniSectorBars({ sectors }: { sectors: SectorTime[] }) {
	if (!sectors || sectors.length === 0) return null;

	return (
		<div
			style={{
				display: "flex",
				gap: 1,
				alignItems: "center",
				marginRight: 4,
				flexShrink: 0,
			}}
		>
			{sectors.map((s, i) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: sector indices are positionally stable
					key={i}
					style={{
						width: 8,
						height: 4,
						borderRadius: 0,
						background: SECTOR_COLOUR[s.status] ?? "#444",
						flexShrink: 0,
						transition: "background 0.3s",
					}}
				/>
			))}
		</div>
	);
}
