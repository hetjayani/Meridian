import {
	type Item,
	type State,
	type Subject,
	subjects,
	resource,
	at,
	clock,
	date,
} from "./model";
export function subjectOf(text: string): Subject | undefined {
	const value = text.trim().toLowerCase();
	return (
		subjects.find((x) => x.toLowerCase() === value) ||
		(value === "maths" || value === "math" ? "Mathematics" : undefined)
	);
}
export const text = (el: Element) =>
	el.textContent?.replace(/\s+/g, " ").trim() || "";
export const headings = (doc: Document) =>
	Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]'));
export const buttons = (doc: ParentNode) =>
	Array.from(
		doc.querySelectorAll('button,[role="button"],[role="tab"]'),
	) as HTMLElement[];
export const button = (doc: ParentNode, label: string) =>
	buttons(doc).find(
		(el) =>
			(label === "Time Table"
				? /^time\s*table$/i.test(text(el))
				: text(el).toLowerCase() === label.toLowerCase()) &&
			!el.matches(":disabled,[aria-disabled=true]"),
	);
export const titleKey = (title: string) =>
	title.toLowerCase().replace(/[\s|.–:-]/g, "");
export function card(h: Element) {
	for (
		let el = h.parentElement;
		el && el !== h.ownerDocument.body;
		el = el.parentElement
	) {
		if (el.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]').length > 1)
			return;
		if (
			/PDFs:\s*\d+.*Videos:\s*\d+/i.test(text(el)) ||
			button(el, "Watch") ||
			button(el, "View")
		)
			return el;
	}
}
export function folders(doc: Document) {
	return headings(doc).filter((h) => {
		const el = card(h);
		return el && /PDFs:\s*\d+.*Videos:\s*\d+/i.test(text(el));
	});
}
export function readPage(doc: Document, path: string[]) {
	const subject = subjectOf(path[0] || "");
	if (!subject || path.length < 2) return [];
	const rows: Item[] = [];
	for (const h of headings(doc)) {
		const parent = card(h);
		if (
			!parent ||
			!text(h) ||
			/\b(upcoming|locked|scheduled|coming soon)\b/i.test(text(parent))
		)
			continue;
		const kind = button(parent, "Watch")
			? "video"
			: button(parent, "View")
				? "note"
				: null;
		if (!kind) continue;
		const v = resource(subject, path[1], text(h), kind, path);
		const stamp = text(parent).match(
			/(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)/i,
		);
		if (stamp) {
			const [, d, m, y, hour, min, ap] = stamp;
			const dt = new Date(d + " " + m + " " + y + " 00:00 UTC");
			if (!Number.isNaN(+dt)) {
				const ms =
					at(date(+dt)) +
					(((+hour % 12) + (ap.toUpperCase() === "PM" ? 12 : 0)) * 60 +
						Number(min)) *
						60000;
				v.release = date(ms) + "T" + clock(ms) + "+05:30";
			}
		}
		const dur = text(parent).match(/\b(\d{1,2}):(\d{2}):(\d{2})\b/);
		if (dur) v.duration = +dur[1] * 3600 + Number(dur[2]) * 60 + Number(dur[3]);
		rows.push(v);
	}
	return rows;
}
export function merge(s: State, rows: Item[]) {
	const added: Item[] = [];
	for (const v of rows) {
		const prev = s.items.find((x) => x.id === v.id);
		if (prev) {
			if (v.path.length) prev.path = v.path;
			if (v.release) prev.release = v.release;
			if (!prev.duration) prev.duration = v.duration;
		} else {
			if (
				v.kind === "video" &&
				s.prefs.setup &&
				v.release &&
				Date.parse(v.release) > s.first &&
				Date.parse(v.release) <= Date.now()
			)
				v.manual = 0;
			s.items.push(v);
			added.push(v);
		}
	}
	for (const note of s.items.filter((x) => x.kind === "note" && !x.link)) {
		const matches = s.items.filter(
			(x) =>
				x.kind === "video" &&
				x.subject === note.subject &&
				x.chapter === note.chapter &&
				titleKey(x.title) === titleKey(note.title),
		);
		if (matches.length === 1) note.link = matches[0].id;
	}
	return added;
}
export function discoverImages(doc: Document, active: boolean) {
	const tab = button(doc, "Time Table");
	if (!tab || !active) return [];
	return Array.from(doc.querySelectorAll("img")).filter(
		(i) =>
			!!(tab.compareDocumentPosition(i) & 4) &&
			i.alt?.toLowerCase() !== "course" &&
			(Math.min(i.naturalWidth || i.width, i.naturalHeight || i.height) >=
				220 ||
				(Math.max(i.naturalWidth || i.width, i.naturalHeight || i.height) >=
					360 &&
					Math.min(i.naturalWidth || i.width, i.naturalHeight || i.height) >=
						100) ||
				!!(
					i.dataset.src ||
					i.dataset.lazySrc ||
					/time\s*table|schedule/i.test(i.alt)
				)) &&
			!i.closest("button,nav,header,[hidden],[aria-hidden=true]"),
	);
}
