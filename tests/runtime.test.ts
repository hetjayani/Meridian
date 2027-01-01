import { test } from "node:test";
import assert from "node:assert/strict";
import { messenger } from "../src/runtime";
test("expired tabs retire on sync throws, rejected messages and missing runtime IDs", async (t) => {
	const invalid = new Error("Extension context invalidated.");
	let stops = 0;
	const send = messenger(() => {
		stops++;
	});
	const runtime = {
		id: "test",
		sendMessage: (): Promise<string> => {
			throw invalid;
		},
	};
	const prior = Object.getOwnPropertyDescriptor(globalThis, "chrome");
	Object.defineProperty(globalThis, "chrome", {
		configurable: true,
		value: { runtime },
	});
	t.after(() => {
		if (prior) Object.defineProperty(globalThis, "chrome", prior);
		else Reflect.deleteProperty(globalThis, "chrome");
	});
	await send("position");
	runtime.sendMessage = async () => {
		throw invalid;
	};
	await send("watch");
	runtime.sendMessage = async () => {
		throw Error("other failure");
	};
	await assert.rejects(send("find"), /other failure/);
	runtime.id = "";
	await send("answer");
	assert.equal(stops, 3);
});
