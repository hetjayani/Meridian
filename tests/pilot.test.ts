import { test } from "node:test";
import assert from "node:assert/strict";
import {
	at,
	blankLesson,
	fresh,
	resource,
	restore,
	correct,
} from "../src/model";
import { initial, plan } from "../src/pilot";
const now = at("2027-02-03", "13:00");
function sample() {
	const s = fresh();
	const v = resource("Physics", "Waves", "L1", "video");
	v.duration = 3600;
	v.position = 1800;
	v.speed = 2;
	v.last = now;
	v.manual = 0;
	s.items = [
		v,
		resource("Physics", "Waves", "Notes", "note"),
		resource("Physics", "Waves", "Chapter module", "note"),
		resource("Chemistry", "Atoms", "One pager", "note"),
	];
	for (const item of s.items) item.found = now - 86400000;
	return s;
}
test("session respects playback, progress, confirmed changes and locks", () => {
	const s = sample(),
		p = initial();
	s.events = [blankLesson("Physics", "2027-02-03", "13:25")];
	assert.equal(
		plan(s, p, now).pool.find((x) => x.v.kind === "video")?.minutes,
		15,
	);
	assert.equal(plan(s, p, now).pool.length, 2);
	assert.ok(plan(s, p, now).rows.every((r) => r.end <= now + 25 * 60000));
	s.events[0].start = "13:10";
	assert.equal(plan(s, p, now).minutes, 10);
	assert.equal(plan(s, p, now + 11 * 60000).rows.length, 0);
	s.events[0].cancelled = true;
	s.tasks.push({
		id: "a",
		title: "test",
		subject: "Physics",
		date: "2027-02-03",
		start: "13:05",
		minutes: 30,
		kind: "",
		locked: true,
		done: false,
		item: "",
		auto: false,
	});
	assert.equal(plan(s, p, now).minutes, 5);
});
test("overlay changes and temporary exclusions survive replanning", () => {
	const s = sample(),
		p = initial();
	p.start = now;
	p.order = [s.items[1].id];
	s.pilot = p;
	assert.equal(plan(restore(s), p, now).rows[0].item?.v.kind, "note");
	s.items[1].read = "Read";
	correct(s.items[0], 100);
	assert.equal(plan(s, p, now).rows.length, 0);
	p.mode = "Light study";
	assert.equal(plan(s, p, now).pool.length, 1);
	p.skip = [s.items[3].id];
	assert.equal(plan(s, p, now).pool.length, 0);
});

test("exam, revision, subject, catch-up and optional material respect scope", () => {
	const s = sample(),
		p = initial();
	s.exams = [
		{
			id: "a",
			title: "Quiz",
			subject: "Physics",
			date: "2027-02-04",
			ready: [],
			chapters: ["waves"],
			type: "School",
		},
	];
	p.mode = "Exam preparation";
	p.exam = "a";
	assert.equal(plan(s, p, now).pool.length, 2);
	p.practice = true;
	assert.equal(plan(s, p, now).pool.length, 3);
	s.exams[0].ready = ["waves"];
	assert.equal(plan(s, p, now).pool.length, 0);
	p.mode = "Revision";
	s.items[1].review = "2027-02-02";
	assert.ok(plan(s, p, now).pool.some((i) => i.review && i.v === s.items[1]));
	p.mode = "Subject focus";
	p.subject = "English";
	assert.equal(plan(s, p, now).pool.length, 0);
	p.mode = "Catch up";
	assert.deepEqual(
		plan(s, p, now).pool.map((i) => i.v),
		[s.items[0]],
	);
	p.mode = "Clear backlogs";
	assert.equal(plan(s, p, now).pool.length, 2);
});
test("breaks, short sessions and an active final minute stay within budget", () => {
	const s = sample(),
		p = initial();
	s.prefs.session = 10;
	s.prefs.pause = 5;
	p.minutes = 23;
	const { rows } = plan(s, p, now);
	assert.equal(rows[1].item, undefined);
	assert.equal(rows.at(-1)?.end, now + 23 * 60000);
	p.mode = "Quick study";
	p.minutes = 5;
	assert.equal(plan(s, p, now).rows.length, 0);
	p.mode = "Balanced";
	p.start = now;
	assert.equal(plan(s, p, now + 270000).rows.at(-1)?.end, now + 300000);
});
