import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { readPage, merge, discoverImages } from "../src/catalogue";
import {
	fresh,
	markNote,
	record,
	correct,
	progress,
	restore,
	resource,
} from "../src/model";
test("revisits keep manual work, match PDF independently, skip upcoming cards", () => {
	const doc = new Window().document as unknown as Document;
	doc.body.innerHTML =
		"<div><h3>Motion | L1</h3><span>8 Dec 2026, 8:01PM</span><button>Watch</button></div><div><h3>Motion | L2</h3><button>Upcoming</button></div>";
	const s = fresh(),
		path = ["Physics", "Motion", "Video"];
	merge(s, readPage(doc, path));
	assert.equal(s.items.length, 1);
	correct(s.items[0], 100);
	merge(s, readPage(doc, path));
	doc.querySelector("button")!.textContent = "View";
	merge(s, readPage(doc, ["Physics", "Motion", "PDF"]));
	assert.equal(s.items.length, 2);
	assert.equal(s.items[1].link, s.items[0].id);
	markNote(s.items[1], "Opened");
	assert.equal(progress(s.items[1]), 0);
	assert.equal(progress(s.items[0]), 100);
	assert.equal(s.items[0].study, 0);
	assert.deepEqual(readPage(doc, ["Biology", "Cells", "PDF"]), []);
});
test("multiple timetable images after the tab are distinguished from course artwork", () => {
	const doc = new Window().document as unknown as Document;
	doc.body.innerHTML =
		'<img alt="course"><button>Time Table</button><img width="400" height="400"><img width="400" height="400"><img width="24" height="24">';
	assert.equal(discoverImages(doc, true).length, 2);
	assert.equal(discoverImages(doc, false).length, 0);
});
test("concurrent tabs, backup recovery and migration preserve measured progress", () => {
	const s = fresh(),
		v = resource("English", "Poems", "Rain", "video");
	v.duration = 10;
	s.items = [v];
	for (const session of ["a", "b"])
		record(s, v, {
			at: 10000,
			start: 0,
			end: 9,
			seconds: 9,
			speed: 1,
			session,
		});
	assert.equal(v.study, 9);
	assert.equal(v.completed, 0);
	record(s, v, {
		at: 11000,
		start: 9,
		end: 10,
		seconds: 1,
		speed: 1,
		session: "a",
	});
	assert.equal(v.completed, 11000);
	assert.deepEqual(restore(JSON.parse(JSON.stringify(s))).items, s.items);
	assert.equal(restore({ version: 1, items: s.items }).items[0].study, 10);
	assert.throws(() => restore({ ...s, items: [v, v] }));
	assert.throws(() =>
		restore({ ...s, items: [{ ...v, url: "https://example.com" }] }),
	);
});

test("timetable tab supports lazy images and narrow previews without paragraph wrappers", () => {
	const doc = new Window().document as unknown as Document;
	doc.body.innerHTML =
		'<div role="tab">Timetable</div><figure><img width="420" height="150" data-src="https://nexttoppers.com/schedule.jpg?v=2"></figure><nav><img width="400" height="400"></nav>';
	assert.equal(discoverImages(doc, true).length, 1);
});
