import { z } from "zod";
export const subjects = [
	"Physics",
	"Chemistry",
	"Mathematics",
	"English",
	"Physical Education",
] as const;
export type Subject = (typeof subjects)[number];
export const course =
	"https://nexttoppers.com/private/course/science-(pcmb)-11th---nirbhay-(26-27)-237?from=my-course";
export const live = "https://nexttoppers.com/private/live-classes";
export const player = /^https:\/\/(?:www\.)?nexttoppers\.com\/play\/\d+-237$/;
export const dayMs = 86400000;
export const date = (t = Date.now()) =>
	new Date(t + 19800000).toISOString().slice(0, 10);
export const at = (d: string, time = "00:00") =>
	Date.parse(d + "T" + time + ":00+05:30");
export const add = (d: string, n: number) => date(at(d) + n * dayMs);
export const weekday = (d: string) => new Date(d + "T00:00Z").getUTCDay();
export const clock = (t = Date.now()) =>
	new Date(t + 19800000).toISOString().slice(11, 16);
export const uid = () => crypto.randomUUID();
const str = z.string().max(10000),
	num = z.number().nonnegative(),
	bool = z.boolean(),
	sub = z.enum(subjects),
	day = z.iso.date(),
	time = z.iso.time({ precision: -1 });
const entry = z.object({
	id: str,
	subject: sub,
	chapter: str,
	title: str,
	kind: z.enum(["video", "note"]),
	path: z.array(str),
	url: z.string().regex(player).or(z.literal("")),
	release: str,
	found: num,
	duration: num,
	position: num,
	ranges: z.array(z.tuple([num, num])),
	study: num,
	speed: num,
	replayed: num,
	sessions: num,
	last: num,
	session: str,
	manual: num.max(100).nullable(),
	beforeComplete: z
		.object({ manual: num.nullable(), baseline: num, skipped: bool })
		.optional(),
	baseline: num,
	completed: num,
	skipped: bool,
	bookmark: bool,
	priority: num,
	difficulty: num,
	annotation: str,
	link: str,
	read: z.enum(["Not opened", "Opened", "Read", "Revised"]),
	revisions: z.array(num),
	review: str,
	confidence: num,
});
export type Item = z.infer<typeof entry>;
export function resource(
	subject: Subject,
	chapter: string,
	title: string,
	kind: Item["kind"],
	path: string[] = [],
): Item {
	const key = [
		subject,
		chapter,
		kind,
		kind === "note" ? path.at(-1) : "",
		title,
	]
		.join("|")
		.toLowerCase()
		.replace(/\s/g, "");
	return {
		id: key,
		subject,
		chapter,
		title,
		kind,
		path,
		url: "",
		release: "",
		found: Date.now(),
		duration: 0,
		position: 0,
		ranges: [],
		study: 0,
		speed: 1,
		replayed: 0,
		sessions: 0,
		last: 0,
		session: "",
		manual: null,
		baseline: 0,
		completed: 0,
		skipped: false,
		bookmark: false,
		priority: 2,
		difficulty: 2,
		annotation: "",
		link: "",
		read: "Not opened",
		revisions: [],
		review: "",
		confidence: 3,
	};
}
const lesson = z.object({
	id: str,
	subject: sub,
	date: day,
	start: time,
	end: time.or(z.literal("")),
	title: str,
	teacher: str,
	confidence: num.max(100),
	cancelled: bool,
	muted: bool,
	changed: str,
	source: str,
	type: str,
	attendance: str,
});
export type Lesson = z.infer<typeof lesson>;
export const blankLesson = (
	subject: Subject,
	d = date(),
	start = "",
): Lesson => ({
	id: uid(),
	subject,
	date: d,
	start,
	end: "",
	title: "",
	teacher: "",
	confidence: 100,
	cancelled: false,
	muted: false,
	changed: "",
	source: "",
	type: "Live class",
	attendance: "",
});
const task = z.object({
	id: str,
	title: str,
	subject: sub,
	date: day,
	start: time.or(z.literal("")),
	minutes: num.positive().max(1440),
	kind: str,
	locked: bool,
	done: bool,
	item: str,
	auto: bool,
});
export type Task = z.infer<typeof task>;
export const makeTask = (
	subject: Subject,
	title: string,
	kind: string,
	minutes = 30,
	item = "",
): Task => ({
	id: uid(),
	title,
	subject,
	date: date(),
	start: "",
	minutes,
	kind,
	locked: false,
	done: false,
	item,
	auto: false,
});
const exam = z.object({
	id: str,
	title: str,
	date: day,
	subject: sub,
	chapters: z.array(str),
	ready: z.array(str),
	type: str,
});
export type Exam = z.infer<typeof exam>;
const prefs = z.object({
	name: str,
	light: bool,
	enabled: bool,
	overlay: bool,
	setup: bool,
	step: num.max(6),
	threshold: num.min(1).max(100),
	grace: num,
	notifications: bool,
	smart: bool.optional(),
	volume: num.max(100).optional(),
	quietStart: time,
	quietEnd: time,
	alerts: z.array(num),
	muted: z.array(sub),
	brief: time,
	summary: time,
	autoAccept: bool,
	intervals: z.array(num.positive()).min(1),
	goal: num.positive(),
	hours: num.max(24),
	speed: num.positive().max(5),
	target: day,
	rest: z.array(num),
	begin: time,
	stop: time,
	session: num.min(5).max(240),
	pause: num,
	homework: num,
	revision: num,
	incoming: num,
	priorities: z.array(sub),
	liveMinutes: num.positive().max(600),
	backup: num,
	autoSync: bool,
	compact: bool,
	spaced: bool,
});
export type Prefs = z.infer<typeof prefs>;
const scan = z.object({
	hash: str,
	received: num,
	info: str,
	drafts: z.array(lesson),
	lines: z.array(str),
	accepted: bool,
});
export type Scan = z.infer<typeof scan>;
const notice = z.object({
	read: bool.optional(),
	until: num.optional(),
	start: num.optional(),
	id: str,
	title: str,
	message: str,
	when: num,
	route: str,
	lesson: str,
});
export type Notice = z.infer<typeof notice>;
export const modes = [
	"Balanced",
	"Clear backlogs",
	"Catch up",
	"Revision",
	"Exam preparation",
	"Quick study",
	"Subject focus",
	"Light study",
] as const;
const pilot = z.object({
	mode: z.enum(modes),
	minutes: num.int().min(1).max(1440),
	subject: sub,
	exam: str,
	weights: z.array(num.max(100)).length(7),
	start: num,
	order: z.array(str),
	skip: z.array(str),
	practice: bool,
	until: bool,
});
export type Pilot = z.infer<typeof pilot>;
const state = z.object({
	pilot: pilot.optional(),
	version: z.literal(2),
	prefs,
	items: z.array(entry),
	events: z.array(lesson),
	tasks: z.array(task),
	exams: z.array(exam),
	scans: z.array(scan),
	history: z.array(notice),
	snoozes: z.array(notice),
	sync: z.object({
		last: num,
		started: num,
		detected: bool,
		message: str,
		folders: z.array(str),
		hidden: z.array(str).optional(),
		timetable: str,
		observed: z.array(sub),
	}),
	activity: z.array(
		z.object({ date: day, hour: num, subject: sub, seconds: num, media: num }),
	),
	trend: z.record(day, num),
	first: num,
	wall: num,
	undo: z.array(entry),
	unmatched: z.array(z.object({ title: str, url: z.string().regex(player) })),
});
export type State = z.infer<typeof state>;
export function fresh(): State {
	return {
		version: 2,
		first: Date.now(),
		prefs: {
			name: "",
			light: false,
			enabled: true,
			overlay: true,
			setup: false,
			step: 0,
			threshold: 100,
			grace: 24,
			notifications: true,
			quietStart: "22:30",
			quietEnd: "07:00",
			alerts: [30, 15, 5, 1, 0],
			muted: [],
			brief: "07:30",
			summary: "21:30",
			autoAccept: false,
			intervals: [1, 3, 7, 14, 30],
			goal: 20,
			hours: 4,
			speed: 1.5,
			target: add(date(), 14),
			rest: [],
			begin: "08:00",
			stop: "22:00",
			session: 50,
			pause: 10,
			homework: 30,
			revision: 20,
			incoming: 0,
			priorities: [],
			liveMinutes: 120,
			backup: 0,
			autoSync: true,
			compact: false,
			spaced: true,
		},
		items: [],
		events: [],
		tasks: [],
		exams: [],
		scans: [],
		history: [],
		snoozes: [],
		sync: {
			last: 0,
			started: 0,
			detected: false,
			message: "Waiting for the course",
			folders: [],
			timetable: "No image scanned yet",
			observed: [],
		},
		activity: [],
		trend: {},
		wall: 0,
		undo: [],
		unmatched: [],
	};
}
export function restore(input: unknown): State {
	const old = z
		.object({ version: z.literal(1), items: z.array(entry) })
		.safeParse(input);
	const data = old.success
		? { ...fresh(), items: old.data.items }
		: state.parse(input);
	for (const rows of [data.items, data.events, data.tasks, data.exams]) {
		if (new Set(rows.map((x) => x.id)).size !== rows.length)
			throw Error("Duplicate records");
	}
	return { ...data, wall: 0, undo: [], sync: { ...data.sync, started: 0 } };
}
export const unique = (v: Item) => v.ranges.reduce((s, [a, b]) => s + b - a, 0);
export const progress = (v: Item) =>
	v.kind === "note"
		? ["Read", "Revised"].includes(v.read)
			? 100
			: 0
		: Math.min(
				100,
				(v.manual ?? 0) +
					(v.duration
						? (100 * Math.max(0, unique(v) - v.baseline)) / v.duration
						: 0),
			);
export const positionPercent = (time: number, total: number) =>
	Math.max(0, Math.min(100, Math.floor((time * 100) / total)));
export const displayProgress = (v: Item) =>
	v.kind === "video" && v.duration > 0 && v.last && !v.completed
		? positionPercent(v.position, v.duration)
		: Math.floor(progress(v));
export const done = (v: Item) => Boolean(v.completed) || progress(v) >= 100;
export const categories = ["video", "note", "module", "pager"] as const;
export const groupName = (k: string) =>
	k === "video"
		? "Video lectures"
		: k === "module"
			? "Modules & important questions"
			: k === "pager"
				? "One pagers"
				: "Notes";
export function category(v: Item) {
	if (v.kind === "video") return "video";
	const label = [...v.path.slice(2), v.title]
		.join(" ")
		.toLowerCase()
		.replace(/[-_–—]+/g, " ");
	if (/\b(?:one|1)\s*page(?:r?s?)?\b/.test(label)) return "pager";
	if (
		/\b(?:modules?|(?:most\s+)?imp(?:ortant)?\.?\s*(?:questions?|ques|qs?|qns?)|miqs?)\b/.test(
			label,
		)
	)
		return "module";
	return "note";
}
export const core = (v: Item) => v.kind === "video" || category(v) === "note";
export const pending = (v: Item) =>
	core(v) &&
	!done(v) &&
	!v.skipped &&
	(v.kind === "note" || v.manual !== null || v.study > 0);
export const remaining = (v: Item) =>
	done(v) || v.skipped ? 0 : v.duration * (1 - progress(v) / 100);
export function correct(v: Item, percent: number | null, threshold = 100) {
	if (percent === 100 && !done(v))
		v.beforeComplete = {
			manual: v.manual,
			baseline: v.baseline,
			skipped: v.skipped,
		};
	else if (percent !== 100) delete v.beforeComplete;
	v.manual = percent;
	v.baseline = percent === null ? 0 : unique(v);
	v.skipped = false;
	v.completed = progress(v) >= threshold ? v.completed || Date.now() : 0;
}
export function toggleDone(v: Item, threshold = 100) {
	if (!done(v)) {
		correct(v, 100, threshold);
		return;
	}
	const prior = v.beforeComplete;
	correct(v, null, threshold);
	if (prior) {
		Object.assign(v, prior);
		v.completed = progress(v) >= threshold ? Date.now() : 0;
	}
	if (done(v)) correct(v, 0, threshold);
}
export function time12(time: string) {
	if (!time) return "";
	const [hour, min] = time.split(":");
	return (+hour % 12 || 12) + ":" + min + (+hour >= 12 ? " PM" : " AM");
}
export function markNote(v: Item, status: Item["read"]) {
	v.read = status;
	if (status === "Opened" || !v.last) v.last = Date.now();
	v.completed = progress(v) === 100 ? v.completed || Date.now() : 0;
	if (status === "Revised") v.revisions.push(Date.now());
}
export type Sample = {
	start: number;
	end: number;
	at: number;
	seconds: number;
	speed: number;
	session: string;
};
export function record(s: State, v: Item, p: Sample) {
	const delta = p.end - p.start;
	if (
		!s.prefs.enabled ||
		!Number.isFinite(delta + p.seconds + p.speed + p.at) ||
		p.start < 0 ||
		delta <= 0 ||
		p.seconds <= 0 ||
		p.seconds > 120 ||
		p.speed <= 0 ||
		delta > p.speed * p.seconds * 1.12 + 0.25 ||
		p.end > v.duration + 0.25 ||
		p.at <= s.wall
	)
		return;
	const seconds = Math.min(p.seconds, delta / p.speed, (p.at - s.wall) / 1000);
	if (seconds <= 0) return;
	const before = unique(v),
		ranges: [number, number][] = [];
	const slice: [number, number] = [
		Math.max(p.start, p.end - seconds * p.speed),
		Math.min(v.duration, p.end),
	];
	for (const r of [...v.ranges, slice].sort((a, b) => a[0] - b[0])) {
		const last = ranges.at(-1);
		if (last && r[0] <= last[1] + 0.03) last[1] = Math.max(last[1], r[1]);
		else ranges.push(r);
	}
	v.ranges = ranges;
	v.replayed += Math.max(0, slice[1] - slice[0] - (unique(v) - before));
	if (v.session !== p.session) {
		v.sessions++;
		v.session = p.session;
	}
	s.wall = p.at;
	v.study += seconds;
	v.last = p.at;
	v.position = p.end;
	v.speed = p.speed;
	if (progress(v) >= 100 && !v.completed) v.completed = p.at;
	let cursor = p.at - seconds * 1000;
	while (cursor < p.at) {
		const d = date(cursor),
			hour = Number(clock(cursor).slice(0, 2)),
			end = Math.min(p.at, at(d) + (hour + 1) * 3600000);
		let row = s.activity.findLast(
			(a) => a.date === d && a.hour === hour && a.subject === v.subject,
		);
		if (!row) {
			row = { date: d, hour, subject: v.subject, seconds: 0, media: 0 };
			s.activity.push(row);
		}
		row.seconds += (end - cursor) / 1000;
		row.media += ((end - cursor) * p.speed) / 1000;
		cursor = end;
	}
}
