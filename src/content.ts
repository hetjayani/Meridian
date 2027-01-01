import { positionPercent, course, player, uid, type Item } from "./model";
import {
	button,
	headings,
	text,
	folders,
	readPage,
	subjectOf,
	discoverImages,
	card,
} from "./catalogue";
import { connected, messenger } from "./runtime";
const lifetime = new AbortController();
const observer = new MutationObserver(update);
function stop() {
	if (lifetime.signal.aborted) return;
	enabled = false;
	lifetime.abort();
	observer.disconnect();
	clearTimeout(timer);
	cleanup();
	tracked = null;
}
const send = messenger(stop);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(fn: () => T) {
	for (let n = 0; n < 24; n++) {
		const value = fn();
		if (value) return value;
		await wait(350);
	}
	throw Error("Page not ready");
}
const onCourse = () => location.pathname === new URL(course).pathname;
let active = false,
	table = false,
	enabled = true;

const attempted = new Set<string>();
async function images() {
	for (const img of discoverImages(document, table)) {
		const raw =
			img.dataset.src ||
			img.dataset.lazySrc ||
			img.currentSrc ||
			img.getAttribute("src");
		if (!raw) continue;
		let url: URL;
		try {
			url = new URL(raw, document.baseURI);
		} catch {
			continue;
		}
		if (
			!["https:", "data:", "blob:"].includes(url.protocol) ||
			attempted.has(url.href)
		)
			continue;
		attempted.add(url.href);
		let data = url.href;
		if (
			!data.startsWith("data:") &&
			url.hostname !== "dylnd2lqy6eys.cloudfront.net"
		) {
			try {
				const response = await fetch(url, {
					credentials: "same-origin",
					signal: AbortSignal.timeout(12000),
				});
				if (!response.ok) throw Error();
				const blob = await response.blob();
				if (blob.size > 12000000 || !blob.type.startsWith("image/"))
					throw Error();
				data = await new Promise<string>((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(String(reader.result));
					reader.onerror = reject;
					reader.readAsDataURL(blob);
				});
			} catch {
				try {
					if (
						!img.naturalWidth ||
						img.naturalWidth * img.naturalHeight > 24000000
					)
						throw Error();
					const canvas = document.createElement("canvas");
					canvas.width = img.naturalWidth;
					canvas.height = img.naturalHeight;
					canvas.getContext("2d")!.drawImage(img, 0, 0);
					data = canvas.toDataURL();
				} catch {
					await send("downloadFailed");
					continue;
				}
			}
		}
		await send("image", { data });
	}
}
function candidates() {
	const tab = button(document, "Time Table");
	for (const img of document.querySelectorAll<HTMLImageElement>(
		'img[loading="lazy"]',
	))
		if (tab && tab.compareDocumentPosition(img) & 4) img.loading = "eager";
	return discoverImages(document, true).length;
}
async function navigate(label: string) {
	const el = await until(() => button(document, label));
	el.click();
	await wait(450);
}
const ready = () =>
	button(document, "Content") &&
	(folders(document).length ||
		button(document, "Watch") ||
		button(document, "View"));
async function enter(h: Element) {
	(h as HTMLElement).click();
	const label = text(h);
	await until(
		() =>
			ready() &&
			(!h.isConnected ||
				(button(document, label) &&
					!folders(document).some((x) => text(x) === label))),
	);
}
async function root() {
	await navigate("Overview");
	await navigate("Content");
	await until(ready);
}
async function seek(path: string[]) {
	await root();
	for (const name of path)
		await enter(
			await until(() => folders(document).find((x) => text(x) === name)),
		);
}
let count = 0;
async function crawl(path: string[]) {
	if (path.length > 6 || ++count > 250) throw Error("Partial");
	const children = folders(document)
		.map(text)
		.filter((x) => path.length || subjectOf(x));
	const rows = readPage(document, path);
	await send("page", {
		rows,
		path,
		subjects: path.length ? [] : children.map(subjectOf),
	});
	for (
		let page = 1;
		page <= 25 && path.length && button(document, "Next");
		page++
	) {
		const before = headings(document).map(text).join();
		await navigate("Next");
		await until(
			() => ready() && headings(document).map(text).join() !== before,
		);
		children.push(...folders(document).map(text));
		await send("page", { rows: readPage(document, path), path });
	}
	for (const name of new Set(children)) {
		if (!enabled || !onCourse()) throw Error();
		let h = folders(document).find((x) => text(x) === name);
		if (!h) {
			await seek(path);
			h = folders(document).find((x) => text(x) === name);
		}
		if (!h) throw Error();
		await enter(h);
		await crawl([...path, name]);
		if (name !== children.at(-1)) {
			const back = button(document, name);
			if (back) {
				back.click();
				await wait(500);
			}
			if (!folders(document).some((x) => children.includes(text(x))))
				await seek(path);
		}
	}
}
async function job(mode: string, item?: Item) {
	active = true;
	try {
		await until(() => button(document, item ? "Content" : "Time Table"));
		if (item) {
			await seek(item.path);
			const h = headings(document).find((x) => text(x) === item.title);
			const el = h && card(h);
			if (el) {
				const b = button(el, item.kind === "video" ? "Watch" : "View");
				if (b) {
					if (item.kind === "note") await send("opened", { id: item.id });
					b.click();
				}
			}
			return;
		}
		await navigate("Time Table");
		table = true;
		try {
			await until(candidates);
			await wait(700);
			await images();
			if (!attempted.size) throw Error("Missing timetable");
		} catch {
			await send("noImage");
		}
		if (mode === "original") return;
		table = false;
		await root();
		if (!folders(document).some((x) => subjectOf(text(x)))) throw Error();
		await crawl([]);
		await send("finished", {
			success: true,
			message: "Visible folders checked",
		});
	} catch {
		if (!item && !attempted.size) await send("noImage");
		if (mode === "sync")
			await send("finished", {
				success: false,
				message: "Partial sync · sign in or retry",
			});
	} finally {
		active = false;
	}
}
let current = "",
	cleanup = () => {},
	pending = false,
	lastCourse = "";
async function inspect() {
	if (active || pending || !enabled) return;
	if (onCourse() && button(document, "Time Table")) {
		if (lastCourse !== location.href) {
			lastCourse = location.href;
			void send("detected");
		}
		if (table && candidates()) void images();
	}
	const url = location.origin + location.pathname;
	const video = document.querySelector("video");
	const title = headings(document)
		.map(text)
		.find((x) => x && !/study material|my stuff/i.test(x));
	if (!player.test(url) || !video || !title) {
		if (current) {
			cleanup();
			current = "";
		}
		return;
	}
	const key = url + title;
	if (current === key && video === tracked) return;
	cleanup();
	pending = true;
	try {
		const v = await send("find", { title, url });
		if (!v?.id) {
			current = key;
			tracked = video;
			return;
		}
		current = key;
		tracked = video;
		const job = await send("job");
		if (!connected() || !enabled) return stop();
		const live = () =>
			video!.duration === Infinity ||
			!!video!.srcObject ||
			!!video!.closest(".vjs-live,.vjs-liveui") ||
			!!video!
				.closest(".video-js")
				?.querySelector(".vjs-live-control:not(.vjs-hidden)")
				?.getClientRects().length;
		const recorded = () =>
			!live() && Number.isFinite(video!.duration) && video!.duration > 0;
		if (job?.item?.id === v.id && v.position) {
			if (video.readyState) {
				if (recorded())
					video.currentTime = Math.min(v.position, video.duration);
			} else
				video.addEventListener(
					"loadedmetadata",
					() => {
						if (connected() && recorded())
							video.currentTime = Math.min(v.position, video.duration);
					},
					{ once: true },
				);
		}
		const session = uid(),
			controller = new AbortController();
		let start = video.currentTime,
			stamp = Date.now(),
			speed = video.playbackRate,
			running = !video.paused;
		const bar = document.createElement("div");
		const shadow = bar.attachShadow({ mode: "open" });
		const label = document.createElement("span");
		let complete = !!v.done;
		function updateBadge() {
			const value = live()
				? "Live"
				: complete
					? "Completed"
					: recorded()
						? positionPercent(video!.currentTime, video!.duration) + "%"
						: "Waiting for duration";
			const next = "Meridian · " + value;
			if (label.textContent !== next) label.textContent = next;
		}
		updateBadge();
		shadow.append(label);
		type Choice = { id: string; title: string; read: boolean; match: boolean };
		let notes: Choice[] = v.notes || [];
		const menu = document.createElement("div");
		menu.style.cssText =
			"position:absolute;bottom:100%;right:0;max-height:40vh;overflow:auto;padding:10px;width:280px;background:#191b26;border-radius:12px;box-shadow:0 8px 28px #0005";
		menu.hidden = true;
		shadow.append(menu);
		async function chooseNote() {
			const matched = notes.find((n) => n.match);
			const save = async (note: string) => {
				menu.hidden = true;
				render(await send("notesDone", { id: v.id, note }));
			};
			if (matched && !matched.read) {
				await save(matched.id);
				return;
			}
			menu.hidden = !menu.hidden;
			menu.replaceChildren();
			const add = (text: string, action: () => void) => {
				const btn = document.createElement("button");
				btn.style.cssText =
					"display:block;width:100%;text-align:left;color:white;background:#303244;border:none;padding:9px;margin-top:4px;border-radius:6px;cursor:pointer";
				btn.textContent = text;
				btn.onclick = action;
				menu.append(btn);
			};
			menu.textContent = notes.length
				? "Mark chapter notes as read"
				: "No regular notes found. Sync the course in Meridian.";
			for (const n of notes.filter((n) => !n.read))
				add(n.title, () => void save(n.id));
			if (notes.some((n) => !n.read))
				add("Mark all chapter notes read", () => void save("chapter"));
			add("Close", () => {
				menu.hidden = true;
			});
		}
		const controls = new Map<string, HTMLButtonElement>();
		function render(state: typeof v) {
			if (!state || state.error) return;
			if (state.notes) notes = state.notes;
			complete = !!state.done;
			updateBadge();
			for (const [key, b] of controls) {
				if (key === "complete")
					b.textContent = state.done ? "Undo completion" : "Complete";
				if (key === "notesDone") {
					const match = notes.find((n) => n.match);
					b.textContent =
						match?.read || (notes.length && notes.every((n) => n.read))
							? "✓ Notes done"
							: match
								? "Notes done"
								: "Notes done…";
					b.title = match?.title || "Choose chapter notes";
				}
				if (key === "bookmark")
					b.textContent = state.bookmark ? "Remove bookmark" : "Bookmark";
				if (key === "revision" || key === "plan") {
					b.disabled = !!state[key];
					b.textContent =
						key === "plan"
							? b.disabled
								? "Planned"
								: "Plan"
							: b.disabled
								? "Revision scheduled"
								: "Revise";
				}
			}
		}
		const refresh = (m: { type: string }) => {
			if (m.type === "refresh") void send("find", { title, url }).then(render);
		};
		chrome.runtime.onMessage.addListener(refresh);
		controller.signal.addEventListener("abort", () => {
			if (connected()) chrome.runtime.onMessage.removeListener(refresh);
		});
		if (v.overlay) {
			bar.style.cssText =
				"position:fixed;max-width:calc(100vw - 64px);display:flex;flex-wrap:wrap;align-items:center;gap:4px;bottom:16px;right:18px;z-index:1000;background:#171822;color:white;padding:10px;border-radius:12px;font:13px system-ui";
			for (const [type, name] of Object.entries({
				complete: "Complete",
				notesDone: "Notes done",
				bookmark: "Bookmark",
				revision: "Revise",
				plan: "Plan",
				dashboard: "Dashboard",
			})) {
				const b = document.createElement("button");
				b.textContent = name;
				b.style.cssText =
					"background:#303244;color:white;border:0;padding:6px;margin-left:6px;border-radius:6px;cursor:pointer";
				controls.set(type, b);
				b.onclick = async () => {
					if (type === "notesDone") {
						await chooseNote();
						return;
					}
					const action =
						type === "complete" && b.textContent === "Undo completion"
							? "undoComplete"
							: type;
					b.disabled = true;
					try {
						render(await send(action, { id: v.id }));
					} finally {
						if (type !== "revision" && type !== "plan") b.disabled = false;
					}
				};
				shadow.append(b);
			}
			render(v);
			document.body.append(bar);
		}
		function sample(e: Event) {
			if (!connected()) return stop();
			const now = Date.now(),
				end = video!.currentTime;
			if (location.origin + location.pathname !== url) return;
			updateBadge();
			const finished =
				recorded() && (e.type === "ended" || end >= video!.duration);
			if (!finished && e.type === "timeupdate" && now - stamp < 2500) return;
			if (
				recorded() &&
				!video!.seeking &&
				e.type !== "seeking" &&
				Number.isFinite(end)
			) {
				const meta = e.type === "loadedmetadata" || e.type === "durationchange";
				if (
					meta ||
					e.type === "seeked" ||
					e.type === "playing" ||
					e.type === "pause" ||
					e.type === "ended" ||
					e.type === "pagehide" ||
					e.type === "timeupdate"
				) {
					if (!running || end <= start || meta || e.type === "seeked") {
						void send("position", {
							id: v.id,
							duration: video!.duration,
							finished,
							position: end,
							meta: meta && end === 0 && video!.paused,
							at: now,
						}).then(render);
					}
				}
			}
			if (
				running &&
				!video!.seeking &&
				e.type !== "seeked" &&
				end > start &&
				recorded() &&
				e.type !== "seeking"
			) {
				void send("watch", {
					id: v.id,
					duration: video!.duration,
					finished,
					sample: {
						start,
						end,
						seconds: (now - stamp) / 1000,
						speed,
						at: now,
						session,
					},
				}).then(render);
			}
			running = !video!.paused && !video!.seeking && e.type !== "waiting";
			start = end;
			stamp = now;
			speed = video!.playbackRate;
		}
		cleanup = () => {
			controller.abort();
			bar.remove();
		};
		if (recorded()) sample(new Event("loadedmetadata"));
		for (const type of [
			"durationchange",
			"loadedmetadata",
			"playing",
			"timeupdate",
			"pause",
			"seeking",
			"seeked",
			"ratechange",
			"waiting",
			"ended",
		])
			video.addEventListener(type, sample, { signal: controller.signal });
		window.addEventListener("pagehide", sample, { signal: controller.signal });
	} finally {
		pending = false;
	}
}
let tracked: HTMLVideoElement | null = null,
	timer = 0;
function update() {
	if (!connected()) return stop();
	clearTimeout(timer);
	timer = window.setTimeout(inspect, 300);
}
document.addEventListener(
	"click",
	(e) => {
		if (!onCourse() || active || !enabled) return;
		const el = (e.target as Element).closest(
			'button,[role="tab"],[role="button"]',
		);
		if (!el) return;
		if (/^(Time\s*Table|Content|Test|Overview)$/i.test(text(el))) {
			table = /time\s*table/i.test(text(el));
			if (table) {
				attempted.clear();
				update();
			}
		}
		if (text(el) === "View") {
			const title = headings(document).find((h) => card(h)?.contains(el));
			if (title) void send("openedTitle", { title: text(title) });
		}
	},
	{ capture: true, signal: lifetime.signal },
);
async function start() {
	enabled = (await send("prefs"))?.enabled;
	if (!enabled) return;
	const task = await send("job");
	if (task && onCourse()) await job(task.mode, task.item);
	if (!enabled || !connected()) return stop();
	observer.observe(document.body, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: ["src", "srcset", "data-src", "data-lazy-src"],
	});
	window.addEventListener("pagehide", stop, {
		once: true,
		signal: lifetime.signal,
	});
	document.addEventListener(
		"load",
		(e) => {
			if (table && e.target instanceof HTMLImageElement) update();
		},
		{ capture: true, signal: lifetime.signal },
	);
	document.addEventListener("loadedmetadata", update, {
		capture: true,
		signal: lifetime.signal,
	});
	update();
}
void start();
