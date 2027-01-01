import { chromium } from "playwright";
import { resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const dir = resolve("dist"),
	exe =
		process.env.USERPROFILE +
		"/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
mkdirSync("screenshots", { recursive: true });
const ctx = await chromium.launchPersistentContext("", {
	headless: true,
	channel: "chromium",
	executablePath: existsSync(exe) ? exe : undefined,
	args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
	const sw =
		ctx.serviceWorkers()[0] ||
		(await ctx.waitForEvent("serviceworker", { timeout: 10000 }));
	const prefix =
		new URL(sw.url()).protocol + "//" + new URL(sw.url()).host + "/";
	const p = await ctx.newPage();
	ctx.on("page", (a) => a.on("pageerror", (err) => errors.push(err.message)));
	ctx.on("weberror", (e) => console.log(e.error().message.slice(0, 200)));
	const errors = [];
	ctx.on("console", (m) => {
		if (
			/Estimating resolution|classify_misfit_junk_penalty|merge_fragments_in_matrix/.test(
				m.text(),
			)
		)
			errors.push(m.text());
	});
	p.on("pageerror", (e) => {
		console.log(e.message);
		errors.push(e.message);
	});
	p.on("console", (m) => {
		if (m.type() === "error") console.log(m.text().slice(0, 240));
	});
	p.setDefaultTimeout(20000);
	await p.goto(prefix + "dashboard.html");
	await p.getByText("Finish later").click();
	await p.getByText("Good ", { exact: false }).first().waitFor();
	await p.goto(prefix + "dashboard.html#Lecture%20Library");
	await p.getByText("Add", { exact: true }).click();
	await p.getByPlaceholder("Resource title").fill("Waves | L1");
	await p.getByPlaceholder("Chapter", { exact: true }).fill("Waves");
	await p.locator("[name=minutes]").fill("55");
	await p.getByText("Add resource", { exact: true }).click();
	const tile = async (name) =>
		p
			.locator(".tile[href]")
			.getByText(name, { exact: true })
			.click({ timeout: 30000 });
	const waves = async () => {
		await tile("Physics");
		await tile("Waves");
	};
	await waves();
	await p.getByText("Complete all shown").click();
	await p.getByText(/Completed ·/).waitFor();
	await p.getByText("Undo bulk").click();
	await p.getByText(/Unknown ·/).waitFor();
	await p.goto(prefix + "dashboard.html#Notes");
	await p.getByText("Add", { exact: true }).click();
	await p.getByPlaceholder("Resource title").fill("Waves | L1");
	await p.getByPlaceholder("Chapter", { exact: true }).fill("Waves");
	await p.locator("[name=type]").selectOption("note");
	await p.getByText("Add resource", { exact: true }).click();
	await waves();
	const status = p.locator(".item select").first();
	await status.focus();
	await status.press("ArrowDown");
	await status.press("Enter");
	await p.getByText(/Opened .*revisions/).waitFor();
	await status.selectOption("Read");
	await p.getByText(/Read .*revisions/).waitFor();
	await p.reload();
	assert.equal(await status.inputValue(), "Read");
	console.log("Note selection persisted");
	await status.selectOption("Not opened");
	await p.getByText(/Not opened .*revisions/).waitFor();
	await p.getByPlaceholder("Search chapters and titles").fill("zz-no-match-ZZ");
	await p.getByText(/No matches/).waitFor();
	await p.getByText("Clear search and filters").click();
	await status.waitFor();
	await p.goto(prefix + "dashboard.html#Physics");
	await tile("Waves");
	await p.locator(".resourceGrid .tile").first().waitFor();
	assert.equal(await p.locator(".resourceGrid .tile").count(), 4);
	await tile("Video lectures");
	await p.locator(".item").first().waitFor();
	assert.equal(await p.locator(".item").count(), 1);
	await p.getByRole("link", { name: "Back", exact: true }).click();
	await tile("Notes");
	await status.waitFor();
	await p.goBack();
	await p.locator(".tile").first().waitFor();
	await p.getByRole("link", { name: "Back", exact: true }).click();
	await tile("Waves");
	await p.goto(prefix + "dashboard.html#My%20Subjects");
	await p.getByText("Course coverage & sync").click();
	await p.getByText("Expand all").click();
	await p.getByText("Remove Physics from coverage").click();
	await p.getByText("Removed from coverage").click();
	await p.getByText("Restore Physics").click();
	await p.goto(prefix + "dashboard.html#Dashboard");
	const pilot = p.locator(".pilot");
	const press = async (name) =>
		pilot.getByRole("button", { name, exact: true }).click();
	await press("Skip");
	await press("Restore skipped");
	await press("Start Autopilot");
	await press("120 min");
	await pilot.getByLabel("Study mode").selectOption("Subject focus");
	await pilot.getByLabel("Subject", { exact: true }).selectOption("Physics");
	await pilot
		.getByRole("button", { name: "Down", exact: true })
		.first()
		.click();
	await pilot
		.getByRole("button", { name: "Remove", exact: true })
		.first()
		.click();
	await press("Restore skipped");
	await press("Start session");
	await pilot.getByText("Current session").waitFor();
	await p.reload();
	await pilot.getByText("Current session").waitFor();
	await press("Skip");
	await press("Restore skipped");
	await press("End session");
	await pilot.getByText("Recommended for you").waitFor();
	console.log("Autopilot preview, session persistence and skip passed");
	await p.goto(prefix + "dashboard.html#Calendar");
	await p.getByText("Month", { exact: true }).click();
	await p.locator("article input[type=date]").fill("2026-12-01");
	await p.locator(".grid7 > span").first().waitFor();
	assert.equal(await p.locator(".grid7 > span").count(), 1);
	await p.getByText("Week", { exact: true }).click();
	await p.getByText("Today", { exact: true }).click();
	console.log("Filters, mixed resources, coverage and calendar passed");
	await p.goto(prefix + "dashboard.html#Timetable");
	await p.locator(".syncPanel>summary").click();

	const png = await sharp(
		Buffer.from(
			'<svg width="1100" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g fill="black" font-family="Arial" font-size="32"><text x="40" y="70">Date</text><text x="450" y="70">05:00 PM</text><text x="800" y="70">08:00 PM</text><text x="40" y="170">14 Dec 2027</text><text x="450" y="170">Physics</text><text x="800" y="170">Chemistry</text></g></svg>',
		),
	)
		.png()
		.toBuffer();

	await p
		.locator(".syncPanel [type=file]")
		.setInputFiles({ name: "grid.png", mimeType: "image/png", buffer: png });
	try {
		await p.getByText("Confirm future entries").waitFor({ timeout: 30000 });
		await p.getByText(/2027-12-14 · 5:00 PM · Physics/).waitFor();
		await p.getByText(/2027-12-14 · 8:00 PM · Chemistry/).waitFor();
		await p.getByText("Confirm future entries").click();
		console.log("OCR passed");
	} catch {
		console.log((await p.locator("article").innerText()).slice(0, 400));
		errors.push("OCR");
	}

	const grid = async (time) =>
		sharp(
			Buffer.from(
				'<svg width="1100" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g fill="black" font-family="Arial" font-size="32"><text x="40" y="70">Date</text><text x="450" y="70">' +
					time +
					' PM</text><text x="40" y="170">14 Dec 2027</text><text x="450" y="170">Physics</text></g></svg>',
			),
		)
			.png()
			.toBuffer();
	const updated = await grid("06:30");
	const fixture =
		'<h1>NIRBHAY (26-27)</h1><button onclick="panel.innerHTML=\'\'">Overview</button><button onclick="panel.replaceChildren(document.querySelector(&quot;template&quot;).content.cloneNode(true))">Timetable</button><button onclick="render(0)">Content</button><main id="panel"></main><template id="images"><figure><img width="400" height="300" src="data:image/png;base64,' +
		png.toString("base64") +
		'"><img loading="lazy" width="400" height="160" data-src="/images/weekly?v=2"></figure></template><script>function render(n){panel.innerHTML=n===3?"<div><h4>Atoms | L1</h4><p>14 Dec 2026, 5:00PM</p><button>Watch</button></div>":"<div onclick=render("+(n+1)+")><h4>"+["Chemistry","Atoms","Video"][n]+"</h4><p>PDFs: 0, Videos: 1, Tests: 0</p></div>"}</script>';
	await ctx.route("https://nexttoppers.com/**", (r) =>
		r.fulfill({ contentType: "text/html", body: fixture }),
	);
	await ctx.route("https://nexttoppers.com/images/weekly?v=2", (r) =>
		r.fulfill({ contentType: "image/png", body: updated }),
	);
	await p.getByRole("button", { name: "Sync now" }).first().click();
	await p
		.getByText(/2027-12-14 · 6:30 PM · Physics/)
		.waitFor({ timeout: 45000 })
		.catch(async (e) => {
			console.log((await p.locator("body").innerText()).slice(0, 700));
			for (const tab of ctx.pages())
				if (tab.url().includes("nexttoppers"))
					console.log((await tab.locator("body").innerText()).slice(0, 150));
			throw e;
		});
	await p.getByText("Confirm future entries").click();
	await p.getByText(/2 unique images/).waitFor();
	await p.locator("article input[type=date]").fill("2027-12-14");
	await p.getByText("6:30 PM · Physics", { exact: true }).waitFor();
	assert.equal(
		await p.getByText("5:00 PM · Physics", { exact: true }).count(),
		0,
	);
	await p.getByText("8:00 PM · Chemistry", { exact: true }).waitFor();
	await p.goto(prefix + "dashboard.html#Lecture%20Library");
	await tile("Chemistry");
	await tile("Atoms");
	await p.getByText("Atoms | L1", { exact: true }).waitFor({ timeout: 30000 });
	console.log(
		"Changed image, deduplication, preserved class and folder scan passed",
	);
	const pageTo = async (name) => {
		await p.goto(prefix + "dashboard.html#" + encodeURIComponent(name));
		await p.locator("header b").getByText(name, { exact: true }).waitFor();
	};
	await pageTo("Revision");
	await p.getByText("Add", { exact: true }).click();
	await p.getByPlaceholder("Resource title").fill("Temporary");
	await p.getByPlaceholder("Chapter", { exact: true }).fill("Testing");
	await p.getByText("Add resource", { exact: true }).click();
	await p.getByText("Temporary", { exact: true }).click();
	p.once("dialog", (dialog) => dialog.accept());
	await p.getByText("Remove resource").click();
	await p.getByText(/No revisions scheduled/).waitFor();
	await p.getByText("Manage exams").click();
	await p.getByPlaceholder("Exam title").fill("Practice");
	await p.locator("input[name=date]").fill("2027-01-02");
	await p.getByText("Add exam", { exact: true }).click();
	await p.getByText(/Practice · School/).waitFor();
	await p.getByText("Remove exam").click();
	await pageTo("Lecture Library");
	await waves();
	await p.getByText("Waves | L1", { exact: true }).click();
	const percent = p.locator("[role=dialog] input[type=number]").first();
	await percent.fill("12");
	await percent.blur();
	await p.keyboard.press("Escape");
	await p.getByText(/12% watched/).waitFor();
	const player = await ctx.newPage();
	player.setDefaultTimeout(20000);
	await player.route("https://nexttoppers.com/play/**", (r) =>
		r.fulfill({
			contentType: "text/html",
			body: "<video></video><h1>Waves | L1</h1>",
		}),
	);
	await player.goto("https://nexttoppers.com/play/123-237");
	const click = async (name) =>
		player.getByRole("button", { name, exact: true }).click();
	await click("Notes done");
	await player.getByText(/✓ Notes done/).waitFor();
	await click("Complete");
	await player.getByText("Meridian · Completed").waitFor();
	await click("Undo completion");
	await player.getByRole("button", { name: "Complete", exact: true }).waitFor();
	await player.evaluate(async () => {
		const v = document.querySelector("video");
		const bytes = new Uint8Array(800044).fill(128),
			view = new DataView(bytes.buffer);
		for (const [n, str] of [
			[0, "RIFF"],
			[8, "WAVEfmt "],
			[36, "data"],
		])
			bytes.set(new TextEncoder().encode(str), n);
		for (const [n, value] of [
			[4, 800036],
			[16, 16],
			[24, 8000],
			[28, 8000],
			[40, 800000],
		])
			view.setUint32(n, value, true);
		for (const [n, value] of [
			[20, 1],
			[22, 1],
			[32, 1],
			[34, 8],
		])
			view.setUint16(n, value, true);
		const ready = new Promise((resolve) => (v.onloadedmetadata = resolve));
		v.src = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
		await ready;
		v.currentTime = 30;
	});
	await player.getByText("Meridian · 30%").waitFor();
	await p.getByText(/30% position/).waitFor();
	await player.evaluate(() => {
		const video = document.querySelector("video");
		video.currentTime = 10;
	});
	await player.getByText("Meridian · 10%").waitFor();
	await p.getByText(/10% position/).waitFor();
	await player.evaluate(() => {
		const video = document.querySelector("video");
		video.classList.add("vjs-live");
		video.currentTime = 75;
	});
	await player.getByText("Meridian · Live").waitFor();
	await p.reload();
	await p.getByText(/10% position/).waitFor();
	console.log("Timestamp, rewind and live exclusion passed");
	await player.evaluate(() => {
		const v = document.querySelector("video");
		v.classList.remove("vjs-live");
		v.currentTime = v.duration;
	});
	await player.getByText("Meridian \u00b7 Completed").waitFor();
	await p.getByText(/Completed \u00b7/).waitFor();
	await click("Undo completion");
	await player.getByRole("button", { name: "Complete", exact: true }).waitFor();
	console.log("Notes and end completion passed");
	await click("Bookmark");
	await click("Revise");
	await click("Plan");
	await player.getByText("Planned", { exact: true }).waitFor();
	await player.reload();
	for (const label of ["Revision scheduled", "Remove bookmark", "Planned"])
		await player.getByText(label, { exact: true }).waitFor();
	await player.close();
	await pageTo("Backlogs");
	await waves();
	await tile("Video lectures");
	await p.getByTitle("Toggle completion").click();
	await p.getByText("All caught up here").waitFor();
	await p.getByRole("link", { name: "Back", exact: true }).click();
	await p.getByText("All caught up here").waitFor();
	await p.getByText("All backlogs", { exact: true }).click();
	await p.getByText("No pending work", { exact: true }).waitFor();
	console.log("Backlog completion and navigation passed");
	await pageTo("Dashboard");
	const totals = p.locator(".remainingPair");
	await totals.waitFor();
	assert.deepEqual(await totals.locator("h3").allTextContents(), [
		"1 / 2",
		"0 / 1",
	]);
	assert.deepEqual(await totals.locator("svg text").allTextContents(), [
		"50%",
		"0%",
	]);
	assert.deepEqual(
		await totals
			.locator("svg")
			.evaluateAll((nodes) =>
				nodes.map((n) => n.getBoundingClientRect().width),
			),
		[64, 64],
	);
	const before = await totals.innerText();
	for (const [title, label] of [
		["Chapter module", "Modules & important questions"],
		["One Pager Notes", "One pagers"],
	]) {
		await pageTo("Notes");
		await p.getByText("Add", { exact: true }).click();
		await p.getByPlaceholder("Resource title").fill(title);
		await p.getByPlaceholder("Chapter", { exact: true }).fill("Waves");
		await p.locator("[name=type]").selectOption("note");
		await p.getByText("Add resource", { exact: true }).click();
		await p.getByPlaceholder("Resource title").waitFor({ state: "hidden" });
		await p.goto(prefix + "dashboard.html#Physics");
		await tile("Waves");
		await tile(label);
		await p.locator(".item").getByText(title, { exact: true }).waitFor();
		assert.equal(await p.locator(".item").count(), 1);
	}
	await pageTo("Dashboard");
	await p.getByText(/1 module pending/).waitFor();
	assert.equal(await totals.innerText(), before);
	await p.goto(prefix + "dashboard.html#Physics");
	await tile("Waves");
	await tile("Modules & important questions");
	await p.getByTitle("Toggle completion").click();
	await p.getByText(/Read .*revisions/).waitFor();
	await pageTo("Dashboard");
	assert.equal(await totals.innerText(), before);
	assert.equal(await p.getByText(/module pending/).count(), 0);
	console.log("Supplement cards, reminder and dashboard totals passed");
	console.log(
		"Revision, removal, exams, overlay completion undo and persisted actions passed",
	);
	await p.goto(prefix + "dashboard.html#Dashboard");
	await p.evaluate(async () => {
		const db = await new Promise((r) => {
			const req = indexedDB.open("meridian-local");
			req.onsuccess = () => r(req.result);
		});
		const table = db.transaction("data", "readwrite").objectStore("data");
		const req = table.get("course");
		req.onsuccess = () => {
			const s = req.result;
			const date = (offset = 0) =>
				new Date(Date.now() + 19800000 + offset * 86400000)
					.toISOString()
					.slice(0, 10);
			s.prefs.name = "Alex";
			s.sync.message = "Sample course";
			s.items = [
				"Physics",
				"Chemistry",
				"Mathematics",
				"English",
				"Physical Education",
			].flatMap((subject, i) =>
				Array.from({ length: 12 - i }, (_, j) => ({
					...s.items[0],
					subject,
					title:
						[
							"Standing waves",
							"Chemical equilibrium",
							"Conic sections",
							"The portrait",
							"Fitness",
						][i] +
						" · L" +
						(j + 1),
					chapter: ["Waves", "Equilibrium", "Geometry", "Hornbill", "Training"][
						i
					],
					id: i + "-" + j,
					manual: j < 7 - i ? 100 : 0,
					completed: j < 7 - i ? Date.now() : 0,
				})),
			);
			Object.assign(s.items[7], {
				position: 1600,
				last: Date.now(),
				study: 1600,
				manual: null,
				ranges: [[0, 1600]],
			});
			s.activity = [29, 45, 32, 64, 52, 86, 48].map((m, i) => ({
				subject: "Physics",
				date: date(i - 6),
				hour: 10,
				seconds: m * 60,
				media: m * 90,
			}));
			s.events = [
				{
					id: "demo",
					date: date(1),
					start: "17:00",
					subject: "Mathematics",
					title: "Conic sections · Parabolas",
					teacher: "",
					end: "",
					type: "Live class",
					cancelled: false,
					muted: false,
					changed: "",
					attendance: "",
					confidence: 100,
					source: "",
				},
			];
			s.tasks = [
				{
					id: "a",
					date: date(),
					start: "15:00",
					title: "Review equilibrium notes",
					kind: "Revision",
					minutes: 30,
					done: false,
					subject: "Chemistry",
				},
			];
			table.put(s, "course");
		};
		await new Promise((r) => (table.transaction.oncomplete = r));
	});
	await p.reload();
	await p.getByText(/Good .*Alex/).waitFor();
	await pageTo("Backlogs");
	await p.locator(".tile").first().waitFor();
	await p.screenshot({
		path: "screenshots/backlogs.png",
		animations: "disabled",
	});
	await pageTo("Dashboard");
	await p.getByText(/Good .*Alex/).waitFor();
	for (const width of [1366, 1440, 1920]) {
		await p.setViewportSize({
			width,
			height: width === 1366 ? 768 : width === 1440 ? 900 : 1080,
		});
		await p.screenshot({
			path: "screenshots/dashboard-" + width + ".png",
			animations: "disabled",
		});
		assert.ok(
			await p.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
	}
	await p.getByTitle("Theme").click();
	await p.locator("body.light").waitFor();
	await p.screenshot({ path: "screenshots/light.png", animations: "disabled" });
	for (const page of [
		"My Subjects",
		"Backlogs",
		"Study Planner",
		"Analytics",
		"Revision",
		"Exams",
		"Timetable",
		"Settings",
		"Notes",
		"Live Classes",
	]) {
		await p.locator("nav").getByTitle(page, { exact: true }).click();
		await p.locator("article").waitFor();
	}
	await pageTo("Settings");
	await p.getByRole("button", { name: "Test notification" }).click();
	const card = p.locator("#meridian-alert");
	await card.getByText("Test reminder", { exact: true }).waitFor();
	await p.reload();
	await card.getByRole("button", { name: "Dismiss" }).click();
	await card.waitFor({ state: "detached" });
	await p.evaluate(async () => {
		const db = await new Promise((r) => {
			const req = indexedDB.open("meridian-local");
			req.onsuccess = () => r(req.result);
		});
		const table = db.transaction("data", "readwrite").objectStore("data");
		const req = table.get("course");
		req.onsuccess = () => {
			const s = req.result;
			const start = new Date(Date.now() + 19800000 + 300000).toISOString();
			s.events = [
				{
					...s.events[0],
					subject: "Physics",
					date: start.slice(0, 10),
					start: start.slice(11, 16),
					title: "Test class",
				},
			];
			Object.assign(s.prefs, {
				enabled: true,
				notifications: true,
				quietStart: "00:00",
				quietEnd: "00:00",
				muted: [],
			});
			table.put(s, "course");
		};
		await new Promise((r) => (table.transaction.oncomplete = r));
		await chrome.runtime.sendMessage({ type: "changed" });
	});
	await card
		.getByText(/Physics/)
		.first()
		.waitFor();
	assert.match(await sw.evaluate(() => chrome.action.getBadgeText({})), /m$/);
	await card.getByRole("button", { name: "Snooze 5m" }).click();
	await card.waitFor({ state: "detached" });
	console.log("Persistent reminder and dismissal passed");
	await p.goto(prefix + "popup.html");
	await p.getByText("Open dashboard").waitFor();
	await p.locator("main").screenshot({ path: "screenshots/popup.png" });
	const stale = await ctx.newPage();
	await stale.route("https://nexttoppers.com/play/**", (r) =>
		r.fulfill({
			contentType: "text/html",
			body: "<video></video><h1>Waves | L1</h1>",
		}),
	);
	await stale.goto("https://nexttoppers.com/play/123-237");
	const overlay = stale.getByRole("button", {
		name: /^(Complete|Undo completion)$/,
	});
	await overlay.waitFor({ timeout: 10000 });
	const manager = await ctx.newPage();
	await manager.goto("chrome://extensions/");
	const toggle = manager
		.locator("extensions-item")
		.filter({ hasText: "Meridian" })
		.locator("#enableToggle");
	await toggle.click({ timeout: 10000 });
	await stale.evaluate(() => {
		document.querySelector("video").dispatchEvent(new Event("pause"));
	});
	await overlay.waitFor({ state: "detached", timeout: 4000 });
	await toggle.click({ timeout: 10000 });
	const dashboard = await ctx.newPage();
	await dashboard.goto(prefix + "dashboard.html");
	await dashboard
		.getByText("Good ", { exact: false })
		.first()
		.waitFor({ timeout: 12000 });
	await stale.reload();
	await overlay.waitFor({ timeout: 10000 });
	assert.equal(await overlay.count(), 1);
	console.log("Extension reload and player recovery passed");
	assert.deepEqual(errors, []);
	console.log("Chromium flows passed");
} finally {
	await ctx.close();
}
