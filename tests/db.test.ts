import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/db";
test("concurrent writes survive reopening the extension database", async () => {
	const db = new Store("test");
	await Promise.all([
		db.change((s) => {
			s.prefs.name = "Demo";
		}),
		db.change((s) => {
			s.prefs.light = true;
		}),
	]);
	db.close();
	const r = await new Store("test").read();
	assert.equal(r.prefs.name, "Demo");
	assert.ok(r.prefs.light);
});
