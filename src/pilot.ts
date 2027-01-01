import {
	type State,
	type Pilot,
	type Item,
	at,
	date,
	dayMs,
	category,
	done,
	pending,
	subjects,
	displayProgress,
} from "./model";
import { lengthOf, releaseTime } from "./planner";
import { chapterNo, chapterSort } from "./chapters";

export const factors = [
	"Exam",
	"Backlog age",
	"Sequence",
	"Revision",
	"In progress",
	"Balance",
	"Time fit",
];
export const initial = (): Pilot => ({
	mode: "Balanced",
	minutes: 60,
	subject: subjects[0],
	exam: "",
	weights: [25, 20, 15, 15, 10, 10, 5],
	start: 0,
	order: [],
	skip: [],
	practice: false,
	until: false,
});
const minute = 60000;
function availability(s: State, now: number) {
	const classes = s.events
		.filter((e) => !e.cancelled)
		.map((e) => ({
			start: at(e.date, e.start),
			length: lengthOf(s, e),
			label: e.subject + " class",
			subject: e.subject,
		}))
		.sort((a, b) => a.start - b.start);
	const slots = [
		...classes,
		...s.tasks
			.filter((t) => t.start && !t.done)
			.map((t) => ({
				start: at(t.date, t.start),
				length: t.minutes,
				label: t.title,
			})),
	]
		.filter((t) => t.start + minute * t.length > now)
		.sort((a, b) => a.start - b.start);
	return { busy: slots[0], next: classes.find((c) => c.start > now) };
}
export function plan(s: State, p: Pilot, now: number) {
	const { busy, next } = availability(s, now);
	const start = p.start || now;
	const limit = p.until ? (next?.start ?? now) : start + p.minutes * minute;
	const end = Math.min(limit, busy?.start ?? Infinity);
	const minutes = Math.max(0, Math.ceil((end - now) / minute));
	const today = date(now),
		mode = p.mode;
	const exams = s.exams
		.filter(
			(e) =>
				e.date >= today && (mode !== "Exam preparation" || e.id === p.exam),
		)
		.sort((a, b) => a.date.localeCompare(b.date));
	const activity = s.activity.filter(
		(a) => at(a.date) >= at(today) - 6 * dayMs,
	);
	const study = subjects.map((subject) =>
		activity.reduce((n, a) => n + (a.subject === subject ? a.seconds : 0), 0),
	);
	const total = study.reduce((a, b) => a + b, 0);
	const playback =
		activity.reduce((n, a) => n + a.media, 0) / total || s.prefs.speed;
	const videos = s.items.filter(
		(v) =>
			v.kind === "video" && !done(v) && !v.skipped && releaseTime(v) <= now,
	);
	const first = new Map<string, Item>();
	for (const v of videos) {
		const prev = first.get(v.subject);
		if (!prev || chapterSort(v.subject, v.chapter, prev.chapter) < 0)
			first.set(v.subject, v);
	}
	const readings = s.items
		.filter((v) => category(v) === "note" && v.last && v.completed > v.last)
		.map((v) => (v.completed - v.last) / minute)
		.filter((m) => m >= 1 && m <= 90)
		.sort((a, b) => a - b);
	const noteTime =
		readings.length >= 3 ? readings[Math.floor(readings.length / 2)] : 15;
	const order = new Map(p.order.map((id, i) => [id, i]));
	const pool = s.items
		.flatMap((v) => {
			if (v.skipped || p.skip.includes(v.id) || releaseTime(v) > now) return [];
			const k = category(v),
				due = !!v.review && v.review <= today;
			const exam = exams.find(
				(e) =>
					e.subject === v.subject &&
					(!e.chapters.length ||
						e.chapters.some(
							(c) => c.trim().toLowerCase() === v.chapter.trim().toLowerCase(),
						)) &&
					!e.ready.some(
						(c) => c.trim().toLowerCase() === v.chapter.trim().toLowerCase(),
					),
			);
			const review =
				due ||
				(done(v) &&
					(mode === "Revision" || mode === "Exam preparation") &&
					!v.revisions.some((t) => date(t) === today));
			if (
				(done(v) && !review) ||
				(mode === "Subject focus" && v.subject !== p.subject) ||
				(mode === "Exam preparation" && !exam) ||
				(mode === "Clear backlogs" && !pending(v)) ||
				(mode === "Light study" && k === "video") ||
				(mode === "Revision" && !review && k !== "pager") ||
				(mode === "Catch up" && k !== "video")
			)
				return [];
			if (
				(k === "pager" && !["Light study", "Revision"].includes(mode)) ||
				(k === "module" && !p.practice)
			)
				return [];
			const speed = v.last && v.speed ? v.speed : playback;
			const position =
				v.last && v.position < v.duration
					? v.position
					: (v.duration * displayProgress(v)) / 100;
			const estimate = Math.max(
				1,
				Math.ceil(
					review
						? s.prefs.revision
						: k === "pager"
							? 5
							: k === "module"
								? s.prefs.homework
								: k === "note"
									? noteTime
									: v.duration
										? (v.duration - position) / 60 / speed
										: s.prefs.session,
				),
			);
			if (mode === "Quick study" && estimate > minutes) return [];
			const age = Math.max(0, (now - releaseTime(v)) / dayMs);
			const sequence =
				first.get(v.subject)?.chapter === v.chapter &&
				chapterNo(v.subject, v.chapter);
			const soon = next?.subject === v.subject && date(next.start) === today;
			const partial =
				!done(v) && (displayProgress(v) > 0 || v.read === "Opened");
			const values = [
				exam ? 1 / (1 + (at(exam.date) - at(today)) / dayMs / 7) : 0,
				Math.min(1, age / 7),
				soon || sequence ? 1 : 0,
				due ? 1 : 0,
				partial ? 1 : 0,
				total
					? Math.max(
							0,
							1 -
								(study[subjects.indexOf(v.subject)] * subjects.length) / total,
						)
					: 0,
				estimate <= minutes ? 1 : 0,
			];
			const why = [
				exam?.title + " on " + exam?.date,
				age < 1 ? "Added today" : Math.floor(age) + " days available",
				soon ? "Next class today" : "Early chapter in sequence",
				"Review due " + v.review,
				"Already started",
				"Less study this week",
				"Fits your time",
			];
			const points = values.map((x, i) => x * p.weights[i]);
			const score = Math.round(
				(100 * points.reduce((a, b) => a + b, 0)) /
					(p.weights.reduce((a, b) => a + b, 0) || 1),
			);
			const reason =
				points
					.map((n, i) => ({ n, i }))
					.filter((x) => x.n > 0)
					.sort((a, b) => b.n - a.n)
					.slice(0, 2)
					.map((x) => why[x.i])
					.join(" · ") || "Available to study";
			const rank = order.get(v.id) ?? Infinity;
			return [
				{
					v,
					review,
					score,
					reason,
					minutes: estimate,
					rank,
					unknown: k === "video" && !v.duration && !review,
				},
			];
		})
		.sort(
			(a, b) =>
				a.rank - b.rank ||
				(mode === "Catch up"
					? Number(b.v.subject === next?.subject) -
						Number(a.v.subject === next?.subject)
					: 0) ||
				b.score - a.score ||
				(a.v.subject === b.v.subject
					? chapterSort(a.v.subject, a.v.chapter, b.v.chapter)
					: 0) ||
				a.v.title.localeCompare(b.v.title, "en", { numeric: true }),
		);
	const rows: { item?: (typeof pool)[number]; start: number; end: number }[] =
		[];
	let cursor = now;
	const session = Math.max(1, Math.floor(s.prefs.session)),
		pause = Math.floor(s.prefs.pause);
	const cycle = session + pause;
	const stop = end;
	for (const item of pool) {
		let left = item.minutes * minute;
		while (left > 0 && cursor < stop) {
			const offset = (cursor - start) % (cycle * minute);
			if (offset >= session * minute) {
				const until = Math.min(stop, cursor + cycle * minute - offset);
				rows.push({ start: cursor, end: until });
				cursor = until;
				continue;
			}
			const span = Math.min(session * minute - offset, left, stop - cursor);
			rows.push({ item, start: cursor, end: cursor + span });
			left -= span;
			cursor += span;
		}
		if (cursor >= stop) break;
	}
	return { rows, pool, minutes, busy, next, end, limit };
}
