import { test } from "node:test";
import assert from "node:assert/strict";
import { pairGrid, weekOf } from "../src/week";
test("planner supplies dates and exceptions while timetable supplies subjects and hours", () => {
	const rows = pairGrid(
		[
			["Days", "05:00 PM", "08:00 PM"],
			["Monday", "Maths/Biology", "Physics"],
			["Saturday", "Physics", "Chemistry"],
		],
		[
			["Date", "05:00 PM", "08:00 PM"],
			["21 Dec", "Maths - Sets (L1) / Biology - Cells", "Rotation (L2)"],
			["26 Dec", "Physics - Gravitation", "--"],
			["27 Dec", "Holiday", ""],
		],
		"2026-12-21",
	);
	assert.deepEqual(
		rows.map((r) => [r.date, r.start, r.subject, r.title]),
		[
			["2026-12-21", "17:00", "Mathematics", "Sets (L1)"],
			["2026-12-21", "20:00", "Physics", "Rotation (L2)"],
			["2026-12-26", "17:00", "Physics", "Gravitation"],
		],
	);
});

test("partial day numbers cannot be mistaken for dates", () => {
	assert.equal(
		weekOf([["Date"], ["23 Dw"], ["23 Dw"]], "2026-12-21"),
		undefined,
	);
	assert.equal(
		weekOf([["Date"], ["21 Dec"], ["22 Dec"]], "2026-12-24"),
		"2026-12-21",
	);
});

test("unreadable text is flagged instead of adding corrupted chapter names", () => {
	const rows = pairGrid(
		[
			["Days", "05:00 PM"],
			["Monday", "Maths/Biology"],
		],
		[
			["Date", "05:00 PM"],
			["21 Dec", "Na? alon orbnadon"],
		],
		"2026-12-21",
	);
	assert.equal(rows[0].title, "");
});
