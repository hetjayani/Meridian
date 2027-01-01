import { category, done, type State } from "./model";
function notesFor(s: State, v: import("./model").Item) {
	const notes = s.items.filter(
		(i) =>
			i.subject === v.subject &&
			i.chapter === v.chapter &&
			category(i) === "note",
	);
	const matches = notes.filter(
		(i) =>
			i.link === v.id || (!i.link && titleKey(i.title) === titleKey(v.title)),
	);
	return notes.map((i) => ({
		id: i.id,
		title: i.title,
		read: done(i),
		match: matches.length === 1 && matches[0] === i,
	}));
}
import { toggleDone } from "./model";
import { db } from "./db";
import {
	course,
	live,
	player,
	record,
	correct,
	markNote,
	progress,
	makeTask,
	date,
	type Item,
	type Notice,
	type Scan,
} from "./model";
import {
	startOf,
	accept,
	alerts,
	fingerprint,
	notice,
	quiet,
} from "./schedule";
import { merge, titleKey } from "./catalogue";
import { plan } from "./planner";
const dash = (route = "Dashboard") =>
	chrome.tabs.create({
		url: chrome.runtime.getURL("dashboard.html#" + encodeURIComponent(route)),
	});
function active(s: State) {
	const now = Date.now();
	return s.history.find((n) => {
		if (n.read || n.when > now) return false;
		if (n.id.startsWith("preview-")) return now - n.when < 120000;
		if (
			!s.prefs.enabled ||
			!s.prefs.notifications ||
			quiet(s, now) ||
			s.prefs.smart === false
		)
			return false;
		if (!n.lesson)
			return (
				/^(brief|summary|break|finish|backup)/.test(n.id) &&
				now - n.when < 300000 &&
				(!n.id.startsWith("break") || !!s.pilot?.start)
			);
		return s.events.some(
			(e) =>
				e.id === n.lesson &&
				!e.cancelled &&
				!e.muted &&
				!s.prefs.muted.includes(e.subject) &&
				startOf(e) === n.start &&
				now < startOf(e) + 600000,
		);
	});
}
async function publish() {
	const s = await db.read(),
		n = active(s);
	const min = n?.start ? Math.ceil((n.start - Date.now()) / 60000) : 0;
	const text = n?.start ? (min > 0 ? min + "m" : "LIVE") : n ? "!" : "";
	await chrome.action.setBadgeBackgroundColor({
		color: min > 5 ? "#6352c9" : min > 0 ? "#bf5600" : "#bc2449",
	});
	await chrome.action.setBadgeText({ text });
	if (n) await chrome.alarms.create("ticker", { periodInMinutes: 1 });
	else await chrome.alarms.clear("ticker");
	const msg = { type: "alertsChanged" };
	void chrome.runtime.sendMessage(msg).catch(() => {});
	for (const t of await chrome.tabs.query({ active: true }))
		if (t.id) void chrome.tabs.sendMessage(t.id, msg).catch(() => {});
}
async function notify(n: Notice, test = false) {
	const result = await db.change((s) => {
		if (s.history.some((x) => x.id === n.id)) return;
		const clear: string[] = [];
		if (n.lesson)
			for (const x of s.history)
				if (x.lesson === n.lesson && !x.read) {
					x.read = true;
					clear.push(x.id);
				}
		s.history.unshift({ ...n, read: false });
		s.history.length = Math.min(s.history.length, 500);
		if (
			test ||
			(s.prefs.enabled && s.prefs.notifications && !quiet(s, Date.now()))
		)
			return { volume: s.prefs.volume, clear };
	});
	if (!result) return;
	for (const id of result.clear) await chrome.notifications.clear(id);
	await chrome.notifications
		.create(n.id, {
			type: "basic",
			title: n.title,
			message: n.message,
			iconUrl: "128.png",
			requireInteraction: !!n.lesson || test || n.id.startsWith("break"),
			silent: true,
			...(n.lesson
				? { buttons: [{ title: "Join class" }, { title: "Snooze 5 minutes" }] }
				: {}),
		})
		.catch(() => {});
	if (result.volume) {
		images = images
			.catch(() => {})
			.then(async () => {
				await chrome.offscreen.createDocument({
					url: "ocr.html",
					reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
					justification: "Play the selected local reminder tone",
				});
				try {
					await chrome.runtime.sendMessage({
						type: "tone",
						volume: result.volume,
						count: n.start && n.start <= Date.now() ? 3 : 2,
					});
				} finally {
					await chrome.offscreen.closeDocument();
				}
			})
			.catch(() => {});
	}
	await publish();
}
async function answer(id: string, action: string) {
	const n = await db.change((s) => {
		const row = s.history.find((x) => x.id === id);
		if (!row) return;
		if (!row.read) {
			row.read = true;
			row.until = 0;
			if (action === "later" && row.lesson) {
				row.until = Date.now() + 300000;
				s.snoozes = s.snoozes.filter((x) => x.lesson !== row.lesson);
				s.snoozes.push({
					...notice(
						row.title.split(" starts")[0].split(" started")[0] + " reminder",
						row.message,
						row.route,
						row.lesson,
						row.until,
					),
					start: row.start,
				});
			}
		}
		return row;
	});
	await chrome.notifications.clear(id);
	await schedule();
	if (n && action === "open") {
		if (n.lesson) await chrome.tabs.create({ url: live });
		else await dash(n.route);
	}
}
async function alarms() {
	const s = await db.read();
	const a = alerts(s);
	const desktop = await chrome.notifications.getAll().catch(() => ({}));
	for (const item of s.history) {
		if (
			item.id in desktop &&
			item.lesson &&
			(item.read || !active({ ...s, history: [item] }))
		)
			await chrome.notifications.clear(item.id);
	}
	for (const n of a.filter((x) => x.when <= Date.now())) await notify(n);
	const next = a.find((x) => x.when > Date.now());
	if (next) await chrome.alarms.create("next", { when: next.when });
	else await chrome.alarms.clear("next");
	await publish();
}
let chain = Promise.resolve();
const schedule = () => (chain = chain.catch(() => {}).then(alarms));
async function launch(mode: string, item?: Item) {
	const s = await db.read();
	if (mode === "sync") {
		if (!s.prefs.enabled || Date.now() - s.sync.started < 600000) return;
		await db.change((x) => {
			x.sync.started = Date.now();
			x.sync.message = "Checking course…";
		});
	}
	const tab = await chrome.tabs.create({
		url: "about:blank",
		active: mode !== "sync",
	});
	await chrome.storage.session.set({ ["job" + tab.id]: { mode, item } });
	await chrome.tabs.update(tab.id!, {
		url: item?.url && player.test(item.url) ? item.url : course,
	});
}
async function scan(data: string) {
	if (data.startsWith("https:")) {
		const u = new URL(data);
		if (
			u.origin !== "https://dylnd2lqy6eys.cloudfront.net" ||
			u.username ||
			u.password
		)
			throw Error("Image unavailable");
		const response = await fetch(u, {
			credentials: "omit",
			redirect: "error",
			cache: "no-cache",
			signal: AbortSignal.timeout(20000),
		}).catch(() => {
			throw Error("Image unavailable");
		});
		if (
			!response.ok ||
			!response.headers.get("content-type")?.startsWith("image/")
		)
			throw Error("Image unavailable");
		if (Number(response.headers.get("content-length")) > 12000000)
			throw Error("Unsupported image");
		const bytes = new Uint8Array(await response.arrayBuffer());
		if (bytes.length > 12000000) throw Error("Unsupported image");
		let raw = "";
		for (let i = 0; i < bytes.length; i += 8192)
			raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
		data =
			"data:" +
			response.headers.get("content-type")!.split(";")[0].trim().toLowerCase() +
			";base64," +
			btoa(raw);
	}
	if (
		!/^data:image\/(png|jpeg|jpg|webp|avif);base64,/.test(data) ||
		data.length > 16000000
	)
		throw Error("Unsupported image");
	const hash = await fingerprint(data);
	if ((await db.read()).scans.some((x) => x.hash === hash)) {
		await db.change((s) => {
			s.sync.timetable = "Previously scanned image · no new OCR needed";
		});
		return;
	}
	await db.change((s) => {
		s.sync.timetable = "Reading timetable locally…";
	});
	if (!(await chrome.offscreen.hasDocument()))
		await chrome.offscreen.createDocument({
			url: "ocr.html",
			reasons: [chrome.offscreen.Reason.WORKERS],
			justification: "Read timetable images locally with OCR",
		});
	try {
		const result: Scan = await Promise.race([
			chrome.runtime.sendMessage({ type: "recognize", hash, data }),
			new Promise<never>((_, reject) =>
				setTimeout(() => reject(Error("OCR timeout")), 60000),
			),
		]);
		if (!result) throw Error("OCR failed");
		const changes = await db.change((s) => {
			const auto =
				s.prefs.autoAccept &&
				s.scans.some((x) => x.accepted && x.drafts.length > 0) &&
				result.drafts.length > 0 &&
				result.drafts.every(
					(e) =>
						e.confidence >= 92 &&
						!e.cancelled &&
						!s.events.some(
							(v) =>
								v.date === e.date &&
								(v.start === e.start || v.subject === e.subject),
						),
				);
			result.accepted = auto;
			s.scans.unshift(result);
			s.sync.timetable = result.info;
			if (auto) {
				const diff = accept(s, result.drafts);
				plan(s);
				return diff;
			}
			return [];
		});
		if (result.drafts.length)
			await notify(
				notice(
					"Timetable updated",
					changes[0] || "Review " + result.drafts.length + " proposed classes.",
				),
			);
		await schedule();
	} finally {
		await chrome.offscreen.closeDocument();
	}
}
let images = Promise.resolve();
async function handle(m: any, tab?: number) {
	const key = "job" + tab;
	if (m.type === "stage")
		return db.change((x) => {
			x.sync.timetable = "OCR · " + m.status;
		});
	if (m.type === "openedTitle")
		return db.change((x) => {
			const rows = x.items.filter(
				(v) => v.kind === "note" && v.title === m.title,
			);
			if (rows.length === 1) {
				if (rows[0].read === "Not opened") markNote(rows[0], "Opened");
				rows[0].last = Date.now();
			}
		});
	if (m.type === "confirmed") {
		await schedule();
		if (m.changes?.length)
			await notify(
				notice("Timetable confirmed", m.changes.slice(0, 2).join(" · ")),
			);
		return;
	}
	if (m.type === "changed") {
		for (const tab of await chrome.tabs.query({
			url: [
				"https://nexttoppers.com/play/*",
				"https://www.nexttoppers.com/play/*",
			],
		}))
			if (tab.id)
				void chrome.tabs
					.sendMessage(tab.id, { type: "refresh" })
					.catch(() => {});
		await schedule();
		return;
	}
	if (m.type === "dashboard") {
		await dash();
		return;
	}
	if (m.type === "currentAlert") return active(await db.read());
	if (m.type === "answer") return answer(m.id, m.action);
	if (m.type === "test")
		return notify(
			notice(
				"Test reminder",
				"Your persistent alerts are ready.",
				"Settings",
				"",
				Date.now(),
				"preview-" + Date.now(),
			),
			true,
		);
	if (m.type === "job") return (await chrome.storage.session.get(key))[key];
	if (m.type === "sync" || m.type === "original") return launch(m.type);
	if (m.type === "open") {
		const item = (await db.read()).items.find((x) => x.id === m.id);
		if (item) await launch("open", item);
		return;
	}
	if (m.type === "downloadFailed")
		return db.change((s) => {
			s.sync.timetable =
				"Timetable image download failed. Open the original and upload the saved image.";
		});
	if (m.type === "noImage")
		return db.change((x) => {
			x.sync.timetable =
				"No readable timetable image found. Previous schedule preserved.";
		});
	if (m.type === "weekImages") {
		const run = images
			.catch(() => {})
			.then(async () => {
				await chrome.offscreen.createDocument({
					url: "ocr.html",
					reasons: [chrome.offscreen.Reason.WORKERS],
					justification: "Read two weekly lecture tables locally",
				});
				try {
					const grids = [];
					for (const role of ["timetable", "planner"]) {
						const data = m[role];
						if (
							typeof data !== "string" ||
							data.length > 16000000 ||
							!/^data:image\/(png|jpeg|webp);base64,/.test(data)
						)
							throw Error("Unsupported upload");
						const grid = await chrome.runtime.sendMessage({
							type: "recognize",
							data,
							role,
						});
						if (!Array.isArray(grid)) throw Error("Could not read " + role);
						grids.push(grid);
					}
					return grids;
				} finally {
					await chrome.offscreen.closeDocument();
				}
			});
		images = run.then(
			() => {},
			() => {},
		);
		return run;
	}
	if (m.type === "image") {
		images = images
			.catch(() => {})
			.then(() => scan(m.data))
			.catch(async (err) => {
				await db.change((s) => {
					s.sync.timetable =
						err.message === "Image unavailable"
							? "Timetable download failed. Reopen the original and retry."
							: err.message === "Unsupported image"
								? "Unsupported or oversized timetable image. Upload a PNG or JPEG."
								: "Downloaded timetable but OCR failed. Previous schedule preserved.";
				});
			});
		return images;
	}
	if (m.type === "detected") {
		const s = await db.read();
		if (!s.sync.detected)
			await db.change((x) => {
				x.sync.detected = true;
			});
		if (
			s.prefs.autoSync &&
			Date.now() - Math.max(s.sync.started, s.sync.last) > 21600000
		)
			await launch("sync");
		return;
	}
	if (m.type === "page") {
		const added = await db.change((s) => {
			s.sync.detected = true;
			if (m.path?.length) {
				const path = m.path.join(" / ");
				if (!s.sync.folders.includes(path)) s.sync.folders.push(path);
			}
			for (const sub of m.subjects || [])
				if (!s.sync.observed.includes(sub)) s.sync.observed.push(sub);
			return merge(s, m.rows).filter(
				(x) =>
					x.kind === "video" &&
					x.manual === 0 &&
					!s.prefs.muted.includes(x.subject),
			);
		});
		if (added.length)
			await notify(
				notice(
					"New lectures",
					added.map((x) => x.title).join(", "),
					"Lecture Library",
				),
			);
		return;
	}
	if (m.type === "finished") {
		await db.change((s) => {
			s.sync.started = 0;
			s.sync.message = m.message;
			if (m.success) s.sync.last = Date.now();
		});
		await chrome.storage.session.remove(key);
		if (tab && m.success && !(await chrome.tabs.get(tab)).active)
			await chrome.tabs.remove(tab);
		return;
	}
	if (m.type === "find") {
		const s = await db.read();
		if (!s.prefs.enabled) return;
		const matches = s.items.filter(
			(x) =>
				x.kind === "video" &&
				(x.url === m.url || titleKey(x.title) === titleKey(m.title)),
		);
		const v =
			matches.find((x) => x.url === m.url) ||
			(matches.length === 1 ? matches[0] : null);
		if (!v) {
			if (player.test(m.url) && !s.unmatched.some((x) => x.url === m.url))
				await db.change((x) => {
					x.unmatched.push({ title: m.title, url: m.url });
				});
			return;
		}
		if (!v.url)
			await db.change((x) => {
				x.items.find((i) => i.id === v.id)!.url = m.url;
			});
		return {
			notes: notesFor(s, v),
			id: v.id,
			position: v.position,
			progress: progress(v),
			overlay: s.prefs.overlay,
			done: v.completed,
			bookmark: v.bookmark,
			revision: !!v.review,
			plan: s.tasks.some((t) => t.item === v.id && !t.done),
		};
	}
	if (m.type === "prefs") {
		const s = await db.read();
		return { enabled: s.prefs.enabled, overlay: s.prefs.overlay };
	}
	if (m.id)
		return db.change((s) => {
			const v = s.items.find((x) => x.id === m.id);
			if (!v || !s.prefs.enabled) return;
			if (
				(m.type === "watch" || m.type === "position") &&
				Number.isFinite(m.duration) &&
				m.duration > 0
			) {
				const pos = m.type === "watch" ? m.sample.end : m.position;
				const when = m.type === "watch" ? m.sample.at : m.at;
				if (!Number.isFinite(pos) || !Number.isFinite(when) || when < v.last)
					return;
				v.duration = m.duration;
				if (!m.meta) {
					v.position = Math.max(0, Math.min(pos, v.duration));
					v.last = when;
				}
				if (m.type === "watch") record(s, v, m.sample);
				if (m.finished && !v.completed) correct(v, 100);
			}
			if (m.type === "opened" && v.kind === "note") {
				if (v.read === "Not opened") markNote(v, "Opened");
				v.last = Date.now();
			}
			if (m.type === "complete" && !v.completed) correct(v, 100);
			if (m.type === "undoComplete" && v.completed) toggleDone(v);
			if (m.type === "notesDone" && v.kind === "video") {
				const choices = notesFor(s, v);
				for (const row of choices) {
					if (row.read || !(m.note === "chapter" || m.note === row.id))
						continue;
					const note = s.items.find((i) => i.id === row.id)!;
					if (m.note !== "chapter" && !note.link) note.link = v.id;
					note.read = "Read";
					note.completed = Date.now();
				}
			}
			if (m.type === "bookmark") v.bookmark = !v.bookmark;
			if (m.type === "revision") v.review = date();
			if (m.type === "plan" && !s.tasks.some((t) => t.item === v.id && !t.done))
				s.tasks.push(
					makeTask(v.subject, v.title, "Lecture", s.prefs.session, v.id),
				);
			return {
				notes: m.type === "notesDone" ? notesFor(s, v) : undefined,
				progress: progress(v),
				done: v.completed,
				bookmark: v.bookmark,
				revision: !!v.review,
				plan: s.tasks.some((t) => t.item === v.id && !t.done),
			};
		});
}
chrome.runtime.onMessage.addListener((m, sender, send) => {
	if (["recognize", "tone", "alertsChanged"].includes(m.type)) return;
	handle(m, sender.tab?.id).then(send, (err) => send({ error: String(err) }));
	return true;
});
chrome.notifications.onClicked.addListener((id) => void answer(id, "open"));
chrome.notifications.onButtonClicked.addListener(
	(id, index) => void answer(id, index ? "later" : "open"),
);
async function init() {
	await chrome.alarms.create("refresh", { periodInMinutes: 360 });
	await db.change((s) => {
		if (s.sync.started) {
			s.sync.started = 0;
			s.sync.message = "Sync interrupted · retry";
		}
	});
	await schedule();
}
chrome.runtime.onInstalled.addListener(async (d) => {
	await init();
	if (d.reason === "install") await dash();
});
chrome.runtime.onStartup.addListener(init);
chrome.alarms.onAlarm.addListener(async (a) => {
	await schedule();
	if (a.name === "refresh") {
		const s = await db.read();
		if (s.prefs.autoSync && s.sync.detected) await launch("sync");
	}
});
