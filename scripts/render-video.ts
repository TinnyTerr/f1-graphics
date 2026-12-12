/**
 * Offline alpha-channel video renderer for the broadcast overlay.
 *
 * Steps a stored replay deterministically (POST /api/replay/advance) while
 * Chromium's clock is virtualised via CDP, captures transparent PNG frames,
 * and encodes them with ffmpeg to ProRes 4444 (.mov) and/or VP9 (.webm) —
 * both with a real alpha channel, ready to overlay on footage in an editor.
 *
 * Usage:
 *   bun scripts/render-video.ts --replay replay.f1r [options]
 *
 * Options:
 *   --replay <file>     Replay .f1r binary (or legacy .json)
 *   --fps <n>           Frames per second (default 50)
 *   --duration <s>      Seconds to render (default: full replay length)
 *   --out <path>        Output basename (default out/overlay; extension per format)
 *   --format <f>        prores | vp9 | both (default prores)
 *   --url <url>         Use an already-running server instead of spawning one
 *   --port <n>          Port for the spawned server (default 3111)
 *   --keep-frames       Keep the PNG frame directory after encoding
 *   --patch <json>      Deep-partial AppState patch applied before rendering,
 *                       e.g. '{"graphics":{"timingTowerMode":"gap"}}' —
 *                       useful because the server restores the last operator
 *                       state from .cache/state.json
 *
 * Requires: ffmpeg on PATH, `bunx playwright install chromium` once.
 */

import { mkdir, readFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright";

interface Args {
	replay: string;
	fps: number;
	duration: number | null;
	out: string;
	format: "prores" | "vp9" | "both";
	url: string | null;
	port: number;
	keepFrames: boolean;
	patch: string | null;
}

function parseArgs(argv: string[]): Args {
	const args: Args = {
		replay: "",
		fps: 50,
		duration: null,
		out: "out/overlay",
		format: "prores",
		url: null,
		port: 3111,
		keepFrames: false,
		patch: null,
	};
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		const next = () => argv[++i] ?? "";
		switch (a) {
			case "--replay":
				args.replay = next();
				break;
			case "--fps": {
				const fps = Number(next());
				if (!Number.isFinite(fps) || fps <= 0)
					throw new Error(`Invalid --fps: ${fps}`);
				args.fps = fps;
				break;
			}
			case "--duration": {
				const duration = Number(next());
				if (!Number.isFinite(duration) || duration <= 0)
					throw new Error(`Invalid --duration: ${duration}`);
				args.duration = duration;
				break;
			}
			case "--out":
				args.out = next();
				break;
			case "--format": {
				const f = next();
				if (f !== "prores" && f !== "vp9" && f !== "both")
					throw new Error(`Unknown format: ${f}`);
				args.format = f;
				break;
			}
			case "--url":
				args.url = next();
				break;
			case "--port":
				args.port = Number(next());
				break;
			case "--keep-frames":
				args.keepFrames = true;
				break;
			case "--patch":
				args.patch = next();
				break;
			default:
				throw new Error(`Unknown argument: ${a}`);
		}
	}
	if (!args.replay) throw new Error("--replay <file> is required");
	if (!Number.isFinite(args.fps) || args.fps <= 0)
		throw new Error("--fps must be a positive number");
	return args;
}

async function ensureFfmpeg(): Promise<void> {
	const proc = Bun.spawn(["ffmpeg", "-version"], {
		stdout: "ignore",
		stderr: "ignore",
	});
	if ((await proc.exited) !== 0)
		throw new Error("ffmpeg not found on PATH — install it first");
}

async function waitForServer(url: string, timeoutMs = 15_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url);
			if (res.ok || res.status === 401) return;
		} catch {
			// not up yet
		}
		await Bun.sleep(200);
	}
	throw new Error(`Server did not become ready at ${url}`);
}

async function encode(
	framesDir: string,
	fps: number,
	outBase: string,
	format: Args["format"],
): Promise<string[]> {
	const outputs: string[] = [];
	const jobs: { file: string; codecArgs: string[] }[] = [];
	if (format === "prores" || format === "both")
		jobs.push({
			file: `${outBase}.mov`,
			codecArgs: [
				"-c:v",
				"prores_ks",
				"-profile:v",
				"4444",
				"-pix_fmt",
				"yuva444p10le",
			],
		});
	if (format === "vp9" || format === "both")
		jobs.push({
			file: `${outBase}.webm`,
			codecArgs: [
				"-c:v",
				"libvpx-vp9",
				"-pix_fmt",
				"yuva420p",
				"-auto-alt-ref",
				"0",
				"-b:v",
				"12M",
			],
		});
	for (const job of jobs) {
		console.log(`Encoding ${job.file}…`);
		const proc = Bun.spawn(
			[
				"ffmpeg",
				"-y",
				"-framerate",
				String(fps),
				"-i",
				`${framesDir}/%06d.png`,
				...job.codecArgs,
				job.file,
			],
			{ stdout: "ignore", stderr: "pipe" },
		);
		const stderr = await new Response(proc.stderr).text();
		if ((await proc.exited) !== 0)
			throw new Error(`ffmpeg failed for ${job.file}:\n${stderr}`);
		outputs.push(job.file);
	}
	return outputs;
}

async function main() {
	const args = parseArgs(process.argv.slice(2));
	await ensureFfmpeg();

	const replayBytes = await readFile(args.replay);

	// ── Server ────────────────────────────────────────────────────────────────
	let serverProc: ReturnType<typeof Bun.spawn> | null = null;
	const baseUrl = args.url ?? `http://localhost:${args.port}`;
	if (!args.url) {
		console.log(`Starting server on :${args.port}…`);
		serverProc = Bun.spawn(["bun", "src/index.ts"], {
			cwd: resolve(import.meta.dir, ".."),
			env: {
				...process.env,
				PORT: String(args.port),
				LOG_LEVEL: "warn",
			},
			stdout: "ignore",
			stderr: "inherit",
		});
	}

	const api = async (path: string, body?: unknown) => {
		const res = await fetch(`${baseUrl}/api${path}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		if (!res.ok)
			throw new Error(
				`POST /api${path} → ${res.status}: ${await res.text()}`,
			);
		return (await res.json()) as Record<string, unknown>;
	};

	try {
		await waitForServer(baseUrl);

		const uploadRes = await fetch(`${baseUrl}/api/replay`, {
			method: "POST",
			headers: { "Content-Type": "application/octet-stream" },
			body: replayBytes,
		});
		if (!uploadRes.ok) {
			throw new Error(
				`POST /api/replay → ${uploadRes.status}: ${await uploadRes.text()}`,
			);
		}
		const started = await api("/replay/start-stepped");
		if (args.patch) {
			const res = await fetch(`${baseUrl}/api/state`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: args.patch,
			});
			if (!res.ok)
				throw new Error(
					`PATCH /api/state → ${res.status}: ${await res.text()}`,
				);
		}
		const replayDurationMs = Number(started.durationMs ?? 0);
		const durationMs =
			args.duration !== null ? args.duration * 1000 : replayDurationMs;
		const totalFrames = Math.ceil((durationMs / 1000) * args.fps);
		const frameMs = 1000 / args.fps;
		console.log(
			`Rendering ${totalFrames} frames @ ${args.fps}fps (${(durationMs / 1000).toFixed(1)}s of replay)…`,
		);

		// ── Browser ──────────────────────────────────────────────────────────
		let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
		let framesDir: string | null = null;
		try {
			browser = await chromium.launch();
			const page = await browser.newPage({
				viewport: { width: 1920, height: 1080 },
				deviceScaleFactor: 1,
			});
			await page.goto(`${baseUrl}/?hz=0`, { waitUntil: "networkidle" });
			// Wait for the WS connection to deliver the initial state and fonts.
			await page.waitForFunction(
				() =>
					((window as unknown as { __wsMsgSeq?: number })
						.__wsMsgSeq ?? 0) >= 1,
				undefined,
				{ timeout: 15_000 },
			);
			await page.evaluate(() => document.fonts.ready);

			// Virtualise the page clock so framer-motion (rAF/performance.now) is
			// deterministic: paused between frames, advanced in exact budgets.
			const cdp = await page.context().newCDPSession(page);
			const grantBudget = (budget: number) =>
				new Promise<void>((resolveBudget, rejectBudget) => {
					cdp.once("Emulation.virtualTimeBudgetExpired", () =>
						resolveBudget(),
					);
					cdp.send("Emulation.setVirtualTimePolicy", {
						policy: "pauseIfNetworkFetchesPending",
						budget,
					}).catch(rejectBudget);
				});
			await cdp.send("Emulation.setVirtualTimePolicy", {
				policy: "pause",
			});

			framesDir = resolve(
				dirname(resolve(args.out)),
				`.frames-${Date.now()}`,
			);
			await mkdir(framesDir, { recursive: true });
			await mkdir(dirname(resolve(args.out)), { recursive: true });

			const readSeq = () =>
				page.evaluate(
					() =>
						(window as unknown as { __wsMsgSeq?: number })
							.__wsMsgSeq ?? 0,
				);

			const t0 = Date.now();
			for (let i = 0; i < totalFrames; i++) {
				const timeMs = Math.round(i * frameMs);
				const seqBefore = await readSeq();
				const { fired } = (await api("/replay/advance", {
					timeMs,
				})) as {
					fired: number;
				};

				// Let the frame's time budget elapse; WS messages are delivered
				// while the budget runs, so state patches land inside this window.
				await grantBudget(frameMs);

				// If events fired but the patch hasn't reached the page yet, grant
				// tiny extra budgets until the message counter moves (bounded).
				if (fired > 0) {
					for (
						let tries = 0;
						tries < 50 && (await readSeq()) === seqBefore;
						tries++
					) {
						await grantBudget(1);
					}
				}

				const frame = String(i).padStart(6, "0");
				await page.screenshot({
					path: `${framesDir}/${frame}.png`,
					omitBackground: true,
				});

				if (i % args.fps === 0) {
					const pct = ((i / totalFrames) * 100).toFixed(0);
					const rate = (i + 1) / ((Date.now() - t0) / 1000);
					console.log(
						`  frame ${i}/${totalFrames} (${pct}%) — ${rate.toFixed(1)} fps render speed`,
					);
				}
			}

			await browser.close();
			browser = null;
			await api("/replay/stop");

			const outputs = await encode(
				framesDir,
				args.fps,
				resolve(args.out),
				args.format,
			);
			if (args.keepFrames) console.log(`Frames kept in ${framesDir}`);
			console.log(`Done: ${outputs.join(", ")}`);
		} finally {
			if (browser) await browser.close().catch(() => {});
			if (framesDir && !args.keepFrames) {
				await rm(framesDir, { recursive: true, force: true }).catch(
					() => {},
				);
			}
		}
	} finally {
		serverProc?.kill();
	}
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
