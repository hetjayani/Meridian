import { ruled } from "./gridOcr";
import { createWorker, PSM } from "tesseract.js";
import { parseGrid, times, readDate } from "./schedule";
import type { Scan } from "./model";
async function recognize(
	data: string,
	hash: string,
	role?: string,
): Promise<Scan | string[][]> {
	const url = (path: string) => chrome.runtime.getURL(path);
	if (!role)
		void chrome.runtime.sendMessage({
			type: "stage",
			status: "Decoding image",
		});
	const img = await createImageBitmap(await (await fetch(data)).blob());
	if (!role)
		void chrome.runtime.sendMessage({
			type: "stage",
			status: "Starting local worker",
		});
	const worker = await createWorker(role ? "eng" : ["eng", "hin"], 1, {
		workerPath: url("worker.min.js"),
		workerBlobURL: false,
		corePath: url("tesseract-core-lstm.wasm.js"),
		langPath: url(""),
		cacheMethod: "none",
		logger: (m) => {
			if (!role && m.progress === 0)
				void chrome.runtime.sendMessage({ type: "stage", status: m.status });
		},
		errorHandler: (e) =>
			!role &&
			void chrome.runtime.sendMessage({
				type: "stage",
				status: String(e).slice(0, 100),
			}),
	});
	try {
		await worker.setParameters({
			user_defined_dpi: "300",
			tessedit_pageseg_mode: PSM.SPARSE_TEXT,
		});
		if (role) {
			const cells = await ruled(img, worker, role === "planner");
			if (cells) {
				img.close();
				return cells;
			}
		}
		const canvas = document.createElement("canvas"),
			ctx = canvas.getContext("2d", { willReadFrequently: true })!;
		const w = Math.min(3000, img.width * 2),
			h = Math.round((w * img.height) / img.width);
		canvas.width = w;
		canvas.height = h;
		ctx.drawImage(img, 0, 0, w, h);
		img.close();
		const pixels = ctx.getImageData(0, 0, w, h),
			p = pixels.data;
		let dark = 0;
		for (let i = 0; i < p.length; i += 40) if (p[i + 1] < 120) dark++;
		for (let i = 0; i < p.length; i += 4) {
			const v = 0.3 * p[i] + 0.6 * p[i + 1] + 0.1 * p[i + 2];
			p[i] =
				p[i + 1] =
				p[i + 2] =
					dark > p.length / 80 ? (v > 126 ? 0 : 255) : v < 150 ? 0 : 255;
		}
		ctx.putImageData(pixels, 0, 0);
		if (!role)
			void chrome.runtime.sendMessage({
				type: "stage",
				status: "Reading words",
			});
		const { data: r } = await worker.recognize(
			canvas.toDataURL(),
			{},
			{ blocks: true, text: true },
		);
		const words = (r.blocks || [])
			.flatMap((b) =>
				b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)),
			)
			.map((v) => ({
				x: (v.bbox.x0 + v.bbox.x1) / 2,
				y: (v.bbox.y0 + v.bbox.y1) / 2,
				t: v.text,
				c: v.confidence,
				height: v.bbox.y1 - v.bbox.y0,
			}))
			.sort((a, b) => a.y - b.y);
		const rows: (typeof words)[] = [];
		for (const word of words) {
			const row = rows.at(-1);
			if (row && Math.abs(row[0].y - word.y) < Math.max(8, word.height * 0.7))
				row.push(word);
			else rows.push([word]);
		}
		const join = (row: typeof words) => row.map((v) => v.t).join(" ");
		const lines = rows.map((row) => join(row.sort((a, b) => a.x - b.x)));
		const grid: string[][] = [];
		let centers: number[] = [];
		for (const row of rows) {
			const line = join(row);
			if (times(line).length && !readDate(line)) {
				centers = row.filter((v) => /\d[:.]\d\d/.test(v.t)).map((v) => v.x);
				if (centers.length === times(line).length)
					grid.push([
						"Date",
						...times(line).map((t) => (+t.slice(0, 2) <= 12 ? t + " AM" : t)),
					]);
				else centers = [];
				continue;
			}
			if (!centers.length) continue;
			const cells = Array.from(
				{ length: centers.length + 1 },
				() => [] as typeof words,
			);
			for (const v of row) {
				const i = centers.findIndex(
					(x, j) => v.x < (x + (centers[j + 1] ?? w * 2)) / 2,
				);
				cells[v.x < centers[0] * 0.54 ? 0 : i + 1].push(v);
			}
			if (
				readDate(join(cells[0])) ||
				(role && /^(mon|tue|wed|thu|fri|sat|sun|[0-9])/i.test(join(cells[0])))
			)
				grid.push(cells.map(join));
		}
		if (role) return grid;
		const drafts = parseGrid(grid, Math.round(r.confidence), hash);
		return {
			hash,
			drafts,
			received: Date.now(),
			accepted: false,
			lines: lines
				.filter((l) => !/biology|hindi|psychology|sociology/i.test(l))
				.slice(0, 80),
			info: drafts.length
				? drafts.length + " dated classes"
				: "No reliable dates and times. Check the original.",
		};
	} finally {
		await worker.terminate();
	}
}
chrome.runtime.onMessage.addListener((m, _, send) => {
	if (m.type !== "recognize") return;
	recognize(m.data, m.hash, m.role).then(send, () => send(null));
	return true;
});

chrome.runtime.onMessage.addListener((m, _, respond) => {
	if (m.type !== "tone") return;
	const ctx = new AudioContext();
	for (let i = 0; i < m.count; i++) {
		const osc = ctx.createOscillator(),
			gain = ctx.createGain(),
			t = ctx.currentTime + i * 0.23;
		osc.frequency.value = [660, 880, 1100][i];
		gain.gain.setValueAtTime(0, t);
		gain.gain.linearRampToValueAtTime(m.volume * 0.002, t + 0.015);
		gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
		osc.connect(gain).connect(ctx.destination);
		osc.start(t);
		osc.stop(t + 0.36);
	}
	setTimeout(() => {
		void ctx.close();
		respond(true);
	}, 1100);
	return true;
});
