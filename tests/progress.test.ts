import { test } from "node:test";
import assert from "node:assert/strict";
import {
	category,
	core,
	pending,
	record,
	progress,
	fresh,
	resource,
	correct,
} from "../src/model";
test("seeks earn no time, rewinding adds study but never duplicates coverage", () => {
	const s = fresh(),
		v = resource("Physics", "Motion", "Motion | L1", "video");
	v.duration = 100;
	s.items.push(v);
	const watch = (start: number, end: number, at: number, speed = 1) =>
		record(s, v, { start, end, at, seconds: 5, speed, session: "one" });
	watch(0, 5, 10000);
	watch(5, 55, 15000);
	watch(0, 5, 20000);
	watch(55, 65, 25000, 2);
	assert.equal(progress(v), 15);
	assert.equal(v.study, 15);
	assert.equal(v.replayed, 5);
	assert.equal(v.position, 65);
	assert.equal(v.sessions, 1);
	correct(v, 85);
	assert.equal(progress(v), 85);
	assert.equal(v.study, 15);
});

import { chapterNo, chapterSort } from "../src/chapters";
test("supplements stay outside completion and backlogs", () => {
	for (const [title, kind] of [
		["Chapter module", "module"],
		["Most Important Questions", "module"],
		["One-Pager Notes", "pager"],
		["Lecture notes", "note"],
	] as const) {
		const n = resource("Physics", "Waves", title, "note");
		assert.equal(category(n), kind);
		assert.equal(core(n), kind === "note");
		assert.equal(pending(n), kind === "note");
	}
});
test("chapter numbers preserve release gaps", () => {
	assert.equal(chapterNo("Physics", "Motion in Straight Line"), 2);
	assert.ok(
		chapterSort(
			"Physics",
			"Units and Measurements",
			"Motion in Straight Line",
		) < 0,
	);
});
