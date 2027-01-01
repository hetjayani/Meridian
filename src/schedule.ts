import { time12 } from "./model";
import {
	type State,
	type Lesson,
	type Notice,
	date,
	clock,
	at,
	add,
	dayMs,
	blankLesson,
	pending,
	uid,
} from "./model";
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const pad = (v: number) => String(v).padStart(2, "0");
export function readDate(line: string) {
	const m = line.match(
		/\b(\d{1,2})(?:st|nd|rd|th)?[\s./-]+([a-z]{3,9}|\d{1,2})(?:[,\s./-]+(\d{4}))?\b/i,
	);
	if (!m) return;
	const month =
		Number(m[2]) || months.indexOf(m[2].toLowerCase().slice(0, 3)) + 1;
	const year = m[3] || (month === 12 ? "2026" : month === 1 ? "2027" : "");
	if (!month || !year) return;
	const d = year + "-" + pad(month) + "-" + pad(+m[1]);
	if (Number.isFinite(at(d)) && date(at(d)) === d)
		return { d, inferred: !m[3] };
}
export function times(line: string) {
	return [
		...line
			.toUpperCase()
			.replaceAll(".M.", "M")
			.matchAll(/\b(\d{1,2})[:.](\d{2})\s*([AP]M)?\b/g),
	].flatMap((m) => {
		let h = +m[1];
		if (h > 23 || +m[2] > 59 || (m[3] && (h < 1 || h > 12))) return [];
		if (m[3]) h = (h % 12) + (m[3] === "PM" ? 12 : 0);
		else if (h >= 1 && h <= 12) return [];
		return [pad(h) + ":" + m[2]];
	});
}
export const names: [Lesson["subject"], RegExp][] = [
	["Mathematics", /\b(?:maths?|mathematics)\b|गणित/i],
	["Physics", /\b(?:phys(?:ics)?|phy)\b|भौतिकी/i],
	["Chemistry", /\bchem(?:istry)?\b|रसायन/i],
	["English", /\beng(?:lish)?\b|अंग्रेजी/i],
	[
		"Physical Education",
		/\b(?:physical\s+education|p\.?\s?e\.?)\b|शारीरिक शिक्षा/i,
	],
];
export function parseGrid(
	grid: string[][],
	confidence: number,
	source: string,
) {
	let headers: string[][] = [];
	const output: Lesson[] = [];
	for (const row of grid) {
		const stamp = readDate(row[0]);
		if (!stamp) {
			if (row.slice(1).some((v) => times(v).length)) headers = row.map(times);
			continue;
		}
		for (const [i, cell] of row.entries()) {
			if (i === 0) continue;
			const value = cell
				.split(/\s*\/\s*(?:bio(?:logy)?|hindi|psychology|sociology)\b/i)[0]
				.trim();
			const matches = names.filter(([, re]) => re.test(value));
			if (matches.length !== 1) continue;
			const [subject, re] = matches[0],
				slot = times(value).length ? times(value) : headers[i];
			if (!slot?.[0] || (slot[1] && slot[1] <= slot[0])) continue;
			const info = value
				.replace(re, "")
				.replace(/\d{1,2}[:.]\d{2}\s*(?:[ap]m)?/gi, "")
				.replace(/^[\s:|–—-]+/, "")
				.trim();
			const [title, teacher = ""] = info.split(/\s+(?:by|with)\s+/i);
			const cancelled = /\bcancell?ed\b|रद्द/i.test(info);
			const e = {
				...blankLesson(subject, stamp.d, slot[0]),
				end: slot[1] || "",
				title,
				teacher,
				source,
				cancelled,
				type: /\b(test|exam)\b/i.test(info) ? "Test" : "Live class",
				confidence: Math.min(
					confidence,
					stamp.inferred || cancelled ? 79 : 100,
				),
			};
			if (
				!output.some(
					(x) =>
						x.subject === subject && x.date === e.date && x.start === e.start,
				)
			)
				output.push(e);
		}
	}
	return output;
}
export async function fingerprint(data: string) {
	const hash = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(data),
	);
	return [...new Uint8Array(hash)]
		.map((x) => x.toString(16).padStart(2, "0"))
		.join("");
}
export const startOf = (e: Lesson) => at(e.date, e.start);
export function accept(s: State, rows: Lesson[], now = Date.now()) {
	const changes: string[] = [];
	for (const e of rows) {
		if (
			!e.start ||
			!Number.isFinite(startOf(e)) ||
			(e.end && e.end <= e.start) ||
			startOf(e) < now
		)
			continue;
		const same = s.events.filter(
			(x) => x.subject === e.subject && x.date === e.date && startOf(x) >= now,
		);
		const prev =
			same.find((x) => x.id === e.id) ||
			same.find((x) => x.start === e.start) ||
			same.find((x) => x.title && x.title === e.title) ||
			(same.length === 1 &&
			!same[0].title &&
			!e.title &&
			same[0].source &&
			same[0].source !== e.source &&
			rows.filter((v) => v.subject === e.subject && v.date === e.date)
				.length === 1
				? same[0]
				: undefined);
		if (prev) {
			if (
				prev.start === e.start &&
				prev.end === e.end &&
				prev.title === e.title &&
				prev.cancelled === e.cancelled &&
				prev.teacher === e.teacher
			)
				continue;
			const changed = e.cancelled
				? "Cancelled"
				: prev.start !== e.start
					? "Moved from " + time12(prev.start)
					: "Updated";
			changes.push(
				e.subject +
					" · " +
					e.date +
					" · " +
					changed +
					(e.cancelled ? "" : " to " + time12(e.start)),
			);
			Object.assign(prev, e, {
				id: prev.id,
				muted: prev.muted,
				attendance: prev.attendance,
				changed,
			});
		} else if (!e.cancelled) {
			s.events.push({ ...e });
			changes.push(e.subject + " · " + e.date + " at " + time12(e.start));
		}
	}
	return changes;
}
export const notice = (
	title: string,
	message: string,
	route = "Timetable",
	lesson = "",
	when = Date.now(),
	id: string = uid(),
): Notice => ({ title, message, route, lesson, when, id });
export function quiet(s: State, when: number) {
	const { quietStart: a, quietEnd: b } = s.prefs,
		c = clock(when);
	return a > b ? c >= a || c < b : c >= a && c < b;
}
export function alerts(s: State, now = Date.now()) {
	const p = s.prefs;
	if (!p.enabled || !p.notifications || (!p.setup && s.events.length === 0))
		return [];
	const rows: Notice[] = [];
	for (const e of s.events) {
		if (
			e.cancelled ||
			e.muted ||
			p.muted.includes(e.subject) ||
			startOf(e) < now - 420000
		)
			continue;
		const start = startOf(e);
		const previous = s.history.find(
			(n) =>
				n.lesson === e.id &&
				n.start === start &&
				n.read &&
				n.until !== undefined,
		);
		if (previous && !previous.until) continue;
		const stages = p.smart === false ? p.alerts : [...p.alerts, 5, 1, 0, -5];
		for (const min of new Set(stages)) {
			if (min < 0 && e.end && at(e.date, e.end) <= start + 300000) continue;
			const t = startOf(e) - min * 60000;
			if (previous?.until && t <= previous.until + 30000) continue;
			rows.push({
				...notice(
					e.subject +
						(min < 0
							? " started 5 min ago"
							: min
								? " starts in " + min + " min"
								: " starts now"),
					[e.title, e.teacher, time12(e.start) + " IST"]
						.filter(Boolean)
						.join(" · "),
					"Live Classes",
					e.id,
					t,
					e.id + "@" + start + "@" + t,
				),
				start,
			});
		}
	}
	for (const d of [date(now), add(date(now), 1)]) {
		const count = (kind: string) =>
			s.items.filter(
				(v) => v.kind === kind && pending(v) && !p.muted.includes(v.subject),
			).length;
		const reviews = s.items.filter(
			(v) => v.review && v.review <= d && !p.muted.includes(v.subject),
		).length;
		const exams = s.exams.filter(
			(x) => x.date >= d && x.date <= add(d, 7) && !p.muted.includes(x.subject),
		);
		const minutes = Math.round(
			s.activity
				.filter((x) => x.date === d)
				.reduce((n, x) => n + x.seconds, 0) / 60,
		);
		rows.push(
			notice(
				"Your study briefing",
				count("video") +
					" pending lectures · " +
					count("note") +
					" notes · " +
					reviews +
					" revisions" +
					(exams.length ? " · " + exams[0].title + " on " + exams[0].date : ""),
				"Study Planner",
				"",
				at(d, p.brief),
				"brief" + d,
			),
		);
		rows.push(
			notice(
				"Today in Meridian",
				minutes +
					" min studied · " +
					s.tasks.filter((x) => !x.done && x.date <= d).length +
					" tasks pending",
				"Analytics",
				"",
				at(d, p.summary),
				"summary" + d,
			),
		);
		if (at(d) - Math.max(s.first, p.backup) >= 14 * dayMs)
			rows.push(
				notice(
					"Save a local backup",
					"Export your progress from Settings.",
					"Settings",
					"",
					at(d, p.brief) + 60000,
					"backup" + d,
				),
			);
	}
	const pilot = s.pilot;
	if (pilot?.start && p.smart !== false) {
		const end = pilot.start + pilot.minutes * 60000;
		const span = Math.max(1, Math.floor(p.session)),
			pause = Math.floor(p.pause);
		for (
			let t = pilot.start + span * 60000;
			pause && t < end;
			t += (span + pause) * 60000
		)
			rows.push(
				notice(
					"Autopilot break",
					"Rest for " + Math.min(pause, Math.ceil((end - t) / 60000)) + " min.",
					"Dashboard",
					"",
					t,
					"break" + t,
				),
			);
		rows.push(
			notice(
				"Session finished",
				"Review your progress in Autopilot.",
				"Dashboard",
				"",
				end,
				"finish" + end,
			),
		);
	}
	return [
		...rows,
		...s.snoozes.filter((n) =>
			s.events.some(
				(e) =>
					e.id === n.lesson &&
					(!n.start || n.start === startOf(e)) &&
					!e.cancelled &&
					!e.muted &&
					!p.muted.includes(e.subject),
			),
		),
	]
		.filter(
			(n) =>
				n.when >= now - 120000 &&
				!quiet(s, n.when) &&
				!s.history.some((x) => x.id === n.id),
		)
		.sort((a, b) => a.when - b.when);
}
