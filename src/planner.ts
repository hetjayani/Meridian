import {
	type State,
	type Lesson,
	type Item,
	type Task,
	at,
	add,
	date,
	clock,
	weekday,
	remaining,
	pending,
	makeTask,
	dayMs,
} from "./model";
export const minute = (t: string) =>
	Number(t.slice(0, 2)) * 60 + Number(t.slice(-2));
export const classes = (s: State, d: string) =>
	s.events.filter((e) => e.date === d && !e.cancelled);
export const lengthOf = (s: State, e: Lesson) =>
	e.end ? minute(e.end) - minute(e.start) : s.prefs.liveMinutes;
export const overlap = (a: number, len: number, b: number, other: number) =>
	a < b + other && b < a + len;
export function conflict(s: State, t: Task | Lesson) {
	if (!t.start) return false;
	const start = minute(t.start),
		len = "minutes" in t ? t.minutes : lengthOf(s, t);
	return (
		start + len > 1440 ||
		classes(s, t.date).some(
			(x) =>
				x.id !== t.id && overlap(start, len, minute(x.start), lengthOf(s, x)),
		) ||
		s.tasks.some(
			(x) =>
				x.id !== t.id &&
				x.date === t.date &&
				x.start &&
				overlap(start, len, minute(x.start), x.minutes),
		)
	);
}
export const releaseTime = (x: Item) => Date.parse(x.release) || x.found;
export const overdue = (s: State, x: Item) =>
	pending(x) && Date.now() - releaseTime(x) >= s.prefs.grace * 3600000;
export function forecast(s: State) {
	const p = s.prefs,
		work = s.items.filter((x) => x.kind === "video" && pending(x)),
		today = date();
	const unknown = work.filter((x) => !x.duration).length;
	const minutes = work.reduce((n, v) => n + remaining(v) / 60, 0),
		adjusted = minutes / p.speed;
	const horizon = Math.max(
		0,
		Math.round((at(p.target) - at(today)) / dayMs) + 1,
	);
	let net = 0,
		byTarget = 0,
		studyDays = 0,
		eta = "";
	for (let i = 0; i < Math.min(730, Math.max(horizon, 365)); i++) {
		const d = add(today, i),
			rest = p.rest.includes(weekday(d));
		const fixed =
			classes(s, d).reduce((n, e) => n + lengthOf(s, e), 0) +
			p.homework +
			p.revision;
		const budget = rest ? 0 : Math.max(0, p.hours * 60 - fixed);
		const blocks = Math.ceil(budget / (p.session + p.pause));
		net +=
			Math.min(
				budget,
				blocks * p.session,
				Math.max(0, budget - (blocks - 1) * p.pause),
			) - p.incoming;
		if (i < horizon) {
			byTarget = net;
			if (!rest) studyDays++;
		}
		if (!eta && !unknown && adjusted && net >= adjusted) eta = d;
	}
	return {
		minutes,
		adjusted,
		eta,
		unknown,
		daily: studyDays ? (adjusted + horizon * p.incoming) / studyDays : 0,
		perDay: studyDays ? Math.ceil(work.length / studyDays) : 0,
		net: horizon ? byTarget / horizon : 0,
		short: Math.max(0, adjusted - byTarget),
		studyDays,
	};
}
function rank(s: State, x: Item, d: string) {
	return (
		x.priority * 10 +
		x.difficulty +
		(s.prefs.priorities.includes(x.subject) ? 30 : 0) +
		(s.exams.some(
			(e) =>
				e.subject === x.subject &&
				e.date >= d &&
				e.date <= add(d, 7) &&
				(!e.chapters.length || e.chapters.includes(x.chapter)),
		)
			? 50
			: 0)
	);
}
export function plan(
	s: State,
	d = date(),
	now = d === date() ? minute(clock()) : 0,
) {
	const p = s.prefs;
	s.tasks = s.tasks.filter((t) => t.done || t.locked || !t.auto || t.date > d);
	const queue = s.tasks.filter((t) => !t.done && !t.locked && t.date <= d);
	for (const t of queue) {
		t.date = d;
		t.start = "";
	}
	if (p.rest.includes(weekday(d))) return;
	const busy = classes(s, d).map((e) => ({
		start: minute(e.start),
		minutes: lengthOf(s, e),
	}));
	for (const t of s.tasks)
		if (t.date === d && t.start)
			busy.push({ start: minute(t.start), minutes: t.minutes });
	busy.sort((a, b) => a.start - b.start);
	let available = p.hours * 60 - busy.reduce((n, x) => n + x.minutes, 0);
	const candidates = s.items.filter(
		(x) =>
			((x.review && x.review <= d) || pending(x)) &&
			!s.tasks.some((t) => t.item === x.id && (!t.done || t.date === d)),
	);
	candidates.sort(
		(a, b) => rank(s, b, d) - rank(s, a, d) || releaseTime(a) - releaseTime(b),
	);
	const sorted = candidates.map((x) => x.subject + "\n" + x.chapter);
	const seen = new Set<string>();
	for (const key of sorted) {
		if (seen.has(key)) continue;
		seen.add(key);
		const group = candidates
			.filter((x) => x.subject + "\n" + x.chapter === key)
			.sort(
				(a, b) =>
					a.title.localeCompare(b.title, "en", { numeric: true }) ||
					b.kind.localeCompare(a.kind),
			);
		for (const x of group) {
			const kind =
				x.review && x.review <= d
					? "Revision"
					: x.kind === "note"
						? "Notes"
						: "Lecture";
			const minutes =
				kind === "Revision"
					? Math.max(5, p.revision)
					: kind === "Notes"
						? 20
						: Math.min(
								p.session,
								Math.ceil(remaining(x) / 60 / p.speed) || p.session,
							);
			queue.push({
				...makeTask(x.subject, x.title, kind, minutes, x.id),
				auto: true,
				date: d,
			});
		}
	}
	let cursor = Math.max(minute(p.begin), Math.ceil(now / 5) * 5);
	const stop = minute(p.stop);
	const place = (t: Task) => {
		let start = cursor;
		for (const b of busy)
			if (overlap(start, t.minutes, b.start, b.minutes))
				start = b.start + b.minutes;
		if (start + t.minutes > stop || t.minutes > available) return false;
		t.start = clock(at(d) + start * 60000);
		if (t.auto) s.tasks.push(t);
		available -= t.minutes;
		cursor = start + t.minutes;
		return true;
	};
	const blocked = new Set<string>();
	for (const t of queue) {
		const item = s.items.find((v) => v.id === t.item);
		const chapter = t.subject + "|" + item?.chapter;
		if (t.kind === "Lecture" && blocked.has(chapter)) continue;
		if (!place(t)) {
			if (t.kind === "Lecture") blocked.add(chapter);
			continue;
		}
		if (
			t.kind === "Lecture" &&
			item &&
			remaining(item) > t.minutes * 60 * p.speed
		)
			blocked.add(chapter);
		if (
			p.pause &&
			available > p.pause &&
			cursor + p.pause <= stop &&
			!busy.some((b) => overlap(cursor, p.pause, b.start, b.minutes))
		)
			place({
				...makeTask(t.subject, "Break", "Break", p.pause),
				auto: true,
				date: d,
			});
		if (available <= 0 || cursor >= stop) break;
	}
}
