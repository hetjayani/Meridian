import { test } from "node:test";
import assert from "node:assert/strict";
import {
	fresh,
	makeTask,
	date,
	blankLesson,
	resource,
	correct,
	weekday,
} from "../src/model";
import { plan, forecast } from "../src/planner";
test("flexible work avoids confirmed classes and locks while respecting rest days", () => {
	const s = fresh(),
		d = date();
	s.prefs.begin = "08:00";
	s.prefs.stop = "15:00";
	s.prefs.hours = 6;
	s.events = [{ ...blankLesson("Physics", d, "08:00"), end: "09:00" }];
	s.tasks = [
		{
			...makeTask("English", "Read", "Homework", 60),
			locked: true,
			start: "09:00",
		},
		makeTask("Physics", "Lab", "Homework", 30),
	];
	plan(s, d, 0);
	assert.equal(s.tasks.find((x) => x.title === "Lab")?.start, "10:00");
	s.prefs.rest = [weekday(d)];
	plan(s, d, 0);
	assert.equal(s.tasks.find((x) => x.title === "Lab")?.start, "");
	assert.equal(s.tasks.find((x) => x.locked)?.start, "09:00");
});
test("unknown durations and negative net capacity cannot produce optimistic ETAs", () => {
	const s = fresh(),
		v = resource("Chemistry", "Matter", "L1", "video");
	correct(v, 0);
	s.items = [v];
	assert.equal(forecast(s).eta, "");
	v.duration = 7200;
	s.prefs.speed = 2;
	s.prefs.incoming = 400;
	assert.equal(forecast(s).adjusted, 60);
	assert.equal(forecast(s).eta, "");
	s.prefs.incoming = 0;
	assert.equal(forecast(s).eta, date());
});
