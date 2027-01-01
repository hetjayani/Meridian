import { series } from "./chapters";
import { add, at, blankLesson, date, weekday, type Lesson } from "./model";
import { names, times } from "./schedule";
const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const dayIndex = (text: string) =>
	days.indexOf(text.trim().slice(0, 3).toLowerCase());
export const monday = (d: string) => add(d, -((weekday(d) + 6) % 7));
function dateFor(text: string, anchor: string) {
	const match = text.match(
		/\b(\d{1,2})(?:[- /.]+|(?=[a-z]))([a-z]{3,}|\d{1,2})\b(?:[ ,./-]+(\d{4}))?/i,
	);
	if (!match) return;
	const m =
		Number(match[2]) ||
		"jan feb mar apr may jun jul aug sep oct nov dec"
			.split(" ")
			.indexOf(match[2].slice(0, 3).toLowerCase()) + 1;
	if (!m) return;
	return [-1, 0, 1]
		.map(
			(offset) =>
				(match[3] || Number(anchor.slice(0, 4)) + offset) +
				"-" +
				String(m).padStart(2, "0") +
				"-" +
				match[1].padStart(2, "0"),
		)
		.filter((d) => Number.isFinite(at(d)) && date(at(d)) === d)
		.sort(
			(a, b) => Math.abs(at(a) - at(anchor)) - Math.abs(at(b) - at(anchor)),
		)[0];
}
export function weekOf(grid: string[][], anchor = date()) {
	const counts = new Map<string, number>();
	for (const [i, row] of grid.slice(1).entries()) {
		const d = dateFor(row[0], anchor);
		if (d) {
			const key = grid.length === 8 ? add(d, -i) : monday(d);
			if (weekday(key) === 1) counts.set(key, (counts.get(key) || 0) + 1);
		}
	}
	return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
const hour = (v: string) =>
	times(v.replace(/[oO]/g, "0").replace(/(\d)([AP]M)/i, "$1 $2"))[0];

function distance(a: string, b: string) {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (const c of a) {
		const next = [row[0] + 1];
		for (let i = 0; i < b.length; i++)
			next.push(
				Math.min(next[i] + 1, row[i + 1] + 1, row[i] + Number(c !== b[i])),
			);
		row = next;
	}
	return row[b.length];
}
const clean = (s: string) =>
	s
		.toLowerCase()
		.replace(/&/g, "and")
		.replace(/[^a-z]/g, "");
function recoverTitle(subject: Lesson["subject"], raw: string) {
	const parts = raw.split(/\s*[|]\s*|(?<=\))\s+/);
	const first = parts[0].replace(/^[a-z]{2,14}\s*[=~©«:-]\s*/i, "");
	if (first === parts[0]) return /[?¢]/.test(raw) ? "" : raw;
	const suffix = first.match(/\((?:L|1|I)?(\d{1,2})\)$/i);
	const title = first.replace(/\([^)]{1,4}\)$/, "").trim();
	const key = clean(title);
	if (key.length < 6 || key.length > 70) return raw;
	let best = "",
		score = 0.51;
	for (const aliases of series[subject]) {
		for (const name of aliases.split("|")) {
			const candidate = clean(name);
			if (candidate === key)
				return suffix ? title + " (L" + suffix[1] + ")" : first;
			const diff =
				distance(candidate, key) / Math.max(candidate.length, key.length);
			if (diff < score) {
				best = name;
				score = diff;
			}
		}
	}
	return best ? best + (suffix ? " (L" + suffix[1] + ")" : "") : raw;
}
export function pairGrid(table: string[][], planner: string[][], week: string) {
	const out: Lesson[] = [];
	const schedule = table.slice(1);
	for (const [index, row] of planner.slice(1).entries()) {
		const day = dayIndex(row[0]);
		const parsed = dateFor(row[0], week);
		const dt =
			day >= 0
				? add(week, day)
				: planner.length === 8
					? add(week, index)
					: parsed;
		if (!dt || /oliday|no classes/i.test(row.join(" "))) continue;
		const idx = (weekday(dt) + 6) % 7;
		const base =
			schedule.find((r) => dayIndex(r[0]) === idx) ??
			(schedule.length === 7 ? schedule[idx] : undefined);
		for (let i = 1; i < row.length; i++) {
			const cell = row[i].split(/\s*\/\s*|\bbiology\b/i)[0].trim();
			if (
				!/[a-z]{3}/i.test(cell) ||
				/^(?:bio(?:logy)?|holiday|off|no class)\b/i.test(cell)
			)
				continue;
			const slot = hour(planner[0]?.[i] || "");
			const match = slot ? table[0]?.findIndex((v) => hour(v) === slot) : -1;
			const col = match > 0 ? match : i;
			const start = slot || hour(table[0]?.[col] || "");
			const scheduled = names.find(([, re]) => re.test(base?.[col] || ""));
			const explicit = names.find(([, re]) => cell.search(re) === 0);
			const subject = explicit?.[0] || scheduled?.[0];
			if (!subject) continue;
			const raw = (explicit ? cell.replace(explicit[1], "") : cell)
				.replace(/^[\s:|–—-]+/, "")
				.trim();
			const title = explicit || !scheduled ? raw : recoverTitle(subject, raw);
			out.push({
				...blankLesson(subject, dt, start || ""),
				source: "weekly-upload",
				title: title.replace(/\s*\(L(\d+)\)/gi, " (L$1)"),
				confidence:
					parsed === dt && explicit?.[0] === scheduled?.[0] && start ? 90 : 65,
			});
		}
	}
	return out;
}
