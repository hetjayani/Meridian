import { test } from "node:test";
import assert from "node:assert/strict";
import { at, blankLesson, clock, date, fresh } from "../src/model";
import { parseGrid, accept, alerts, fingerprint } from "../src/schedule";
test("weekly planner maps columns and filters unowned topics, never dates a weekday alone", async () => {
	const rows = parseGrid(
		[
			["Date", "05:00 PM", "08:00 PM"],
			[
				"14 Dec 2026",
				"Maths - Complex Numbers (L1) / Biology - Cells",
				"Physics - Motion",
			],
			["Tuesday", "Maths", "Physics"],
			["31 Feb 2026", "PE", "English"],
		],
		93,
		"scan",
	);
	assert.deepEqual(
		rows.map((e) => [e.subject, e.date, e.start, e.title]),
		[
			["Mathematics", "2026-12-14", "17:00", "Complex Numbers (L1)"],
			["Physics", "2026-12-14", "20:00", "Motion"],
		],
	);
	assert.equal(date(at("2026-12-14", "00:01") - 120000), "2026-12-13");
	assert.equal(clock(Date.parse("2026-12-14T11:30Z")), "17:00");
	assert.equal(await fingerprint("same"), await fingerprint("same"));
	assert.notEqual(await fingerprint("same"), await fingerprint("new"));
});
test("confirmed updates move alarms, preserve missing and past rows, deduplicate after restart", () => {
	const s = fresh(),
		d = "2027-01-12",
		now = at(d, "09:00");
	const event = { ...blankLesson("Physics", d, "17:00"), title: "Motion" };
	const other = blankLesson("Chemistry", d, "20:00");
	accept(s, [event, other], now);
	accept(s, [{ ...event, id: "b", start: "18:00" }], now);
	assert.equal(s.events.length, 2);
	const a = alerts(s, now).filter((x) => x.lesson === event.id);
	assert.deepEqual(
		a.map((x) => clock(x.when)),
		["17:30", "17:45", "17:55", "17:59", "18:00", "18:05"],
	);
	s.history.push(a[0]);
	assert.equal(
		alerts(structuredClone(s), now).filter((x) => x.lesson === event.id).length,
		5,
	);
	accept(s, [{ ...event, cancelled: true }], now + 86400000);
	assert.equal(s.events[0].cancelled, false);
	accept(s, [{ ...event, cancelled: true }], now);
	assert.equal(alerts(s, now).filter((x) => x.lesson === event.id).length, 0);
});

test("class escalation respects snooze, acknowledgement and rescheduling", () => {
	const s = fresh(),
		e = blankLesson("Physics", "2027-01-12", "17:00"),
		start = at(e.date, e.start);
	s.events = [e];
	const due = () => alerts(s, start - 300000).filter((n) => n.lesson === e.id);
	const first = due()[0];
	assert.equal(first.when, start - 300000);
	s.history = [{ ...first, read: true, until: start + 60000 }];
	assert.ok(due().every((n) => n.when >= start + 60000));
	s.history[0].until = 0;
	assert.equal(due().length, 0);
	e.start = "18:00";
	assert.ok(due().length > 0);
});
