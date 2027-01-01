import { WeekImport } from "./WeekImport";
import { Autopilot } from "./Autopilot";
import { category, categories, groupName } from "./model";
import { Browse, locationParts } from "./Browse";
import { useState, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { liveQuery } from "dexie";
import {
	LayoutDashboard,
	Layers,
	PlaySquare,
	Radio,
	CalendarDays,
	ListChecks,
	Notebook,
	CalendarClock,
	History,
	ChartNoAxesCombined,
	Calendar,
	Settings,
	Search,
	Bell,
	Sun,
	Moon,
	RefreshCw,
	PanelLeft,
	ArrowUpRight,
	Bookmark,
	ChevronRight,
	Check,
	Plus,
	X,
} from "lucide-react";
import { db, change } from "./db";
import {
	date,
	clock,
	at,
	add,
	dayMs,
	subjects,
	progress,
	displayProgress,
	correct,
	toggleDone,
	time12,
	markNote,
	done,
	pending,
	remaining,
	fresh,
	restore,
	blankLesson,
	makeTask,
	resource,
	uid,
	course,
	live,
	type State,
	type Item,
	type Subject,
	type Prefs,
	type Lesson,
	type Task,
	weekday,
} from "./model";
import { accept, startOf } from "./schedule";
import { forecast, plan, conflict, overdue, lengthOf, minute } from "./planner";
const routes = [
	"Dashboard",
	"My Subjects",
	"Lecture Library",
	"Live Classes",
	"Timetable",
	"Backlogs",
	"Notes",
	"Study Planner",
	"Revision",
	"Analytics",
	"Exams",
	"Settings",
];
const icons = [
	LayoutDashboard,
	Layers,
	PlaySquare,
	Radio,
	CalendarDays,
	ListChecks,
	Notebook,
	CalendarClock,
	History,
	ChartNoAxesCombined,
	Calendar,
	Settings,
];
const popup = location.pathname.includes("popup");
const cmd = (type: string, args = {}) =>
	chrome.runtime.sendMessage({ type, ...args });
const go = (route: string) => {
	if (popup)
		chrome.tabs.create({
			url: chrome.runtime.getURL("dashboard.html#" + encodeURIComponent(route)),
		});
	else location.hash = encodeURIComponent(route);
};
const color = (sub: Subject) =>
	["#73b3ff", "#4dd9ae", "#b297ff", "#ffbf66", "#ff8da4"][
		subjects.indexOf(sub)
	];
const duration = (sec: number) =>
	sec >= 3600
		? Math.floor(sec / 3600) + "h " + Math.floor((sec % 3600) / 60) + "m"
		: sec >= 60
			? Math.floor(sec / 60) + "m"
			: Math.floor(sec) + "s";
const pretty = (d: string) =>
	new Date(d + "T00:00Z").toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
		weekday: "short",
		timeZone: "UTC",
	});
const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
const today = () => date();
function Art({ sub }: { sub: Subject }) {
	return (
		<svg
			width="78"
			height="60"
			viewBox="0 0 80 60"
			fill="none"
			stroke={color(sub)}
			strokeWidth="1.5"
			aria-hidden="true"
		>
			{
				[
					<g key="a">
						{[0, 60, 120].map((a) => (
							<ellipse
								key={a}
								cx="40"
								cy="30"
								rx="30"
								ry="10"
								transform={"rotate(" + a + " 40 30)"}
							/>
						))}
						<circle cx="40" cy="30" r="3" fill={color(sub)} />
					</g>,
					<path
						key="b"
						d="M12 27l14-8 14 8v16l-14 8-14-8zm28 0 14-8 14 8v16l-14 8-14-8M26 19V4m28 15V4M16 29l10-6m19 17 9 6 10-6"
					/>,
					<g key="c">
						{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
							<rect
								key={i * 9}
								x="23"
								y="13"
								width="34"
								height="34"
								transform={"rotate(" + i * 9 + " 40 30)"}
							/>
						))}
					</g>,
					<path
						key="d"
						d="M40 20Q30 9 11 12v32q19-3 29 7 10-10 29-7V12Q50 9 40 20v31M17 21l16 4m-16 4 16 4m14-8 16-4m-16 12 16-4"
					/>,
					<path key="e" d="M5 32h17l9-22 13 41 9-28 6 9h16M10 40h11M60 40h9" />,
				][subjects.indexOf(sub)]
			}
		</svg>
	);
}
function Ring({ value }: { value: number }) {
	return (
		<svg
			role="img"
			aria-label={value + "% remaining"}
			width="64"
			height="64"
			viewBox="0 0 64 64"
		>
			<circle
				cx="32"
				cy="32"
				r="27"
				fill="none"
				stroke="var(--line)"
				strokeWidth="5"
			/>
			<circle
				cx="32"
				cy="32"
				r="27"
				fill="none"
				stroke="currentColor"
				strokeWidth="5"
				transform="rotate(-90 32 32)"
				strokeLinecap={value ? "round" : "butt"}
				pathLength="100"
				strokeDasharray={value + " 100"}
			/>
			<text x="32" y="37" textAnchor="middle" fill="var(--text)" fontSize="14">
				{Math.round(value)}%
			</text>
		</svg>
	);
}
function download(name: string, data: string) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([data]));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function App() {
	const [s, set] = useState<State>(),
		[parts, route] = useState(locationParts),
		[modal, show] = useState(""),
		[q, search] = useState(""),
		[filter, choose] = useState("All"),
		[sub, select] = useState<Subject | "">(""),
		[small, collapse] = useState(false),
		[d, day] = useState(today),
		[view, viewAs] = useState("Week"),
		[toast, say] = useState(""),
		[selected, pick] = useState<string[]>([]),
		[lesson, edit] = useState<Lesson>(),
		[sort, order] = useState("Chapter"),
		[from, since] = useState(add(date(), -6)),
		[to, until] = useState(date()),
		[now, tick] = useState(Date.now());
	const [page = "Dashboard", ...path] = parts[0] ? parts : ["Dashboard"];
	useEffect(() => {
		void db.read().then(set, (e) => say(String(e)));
		const live = liveQuery(() => db.data.get("course")).subscribe({
			next: (value) => {
				if (value) set(value);
			},
			error: (e) => say(String(e)),
		});
		const hash = () => {
			route(locationParts());
			show("");
			search("");
			choose("All");
			select("");
			pick([]);
			window.scrollTo(0, 0);
		};
		const key = (e: KeyboardEvent) => {
			if (e.ctrlKey && e.key === "k") {
				e.preventDefault();
				show("Search");
				search("");
			}
			if (e.key === "Escape") {
				show("");
				edit(undefined);
			}
		};
		window.addEventListener("hashchange", hash);
		window.addEventListener("keydown", key);
		const timer = setInterval(() => tick(Date.now()), 15000);
		return () => {
			live.unsubscribe();
			clearInterval(timer);
			window.removeEventListener("hashchange", hash);
			window.removeEventListener("keydown", key);
		};
	}, []);
	useEffect(() => {
		if (toast) {
			const t = setTimeout(() => say(""), 2800);
			return () => clearTimeout(t);
		}
	}, [toast]);
	useEffect(() => {
		document.body.className = s?.prefs.light ? "light" : "";
	}, [s?.prefs.light]);
	if (!s) return <div className="loading">Loading Meridian… {toast}</div>;
	const p = s.prefs,
		t = date(now),
		videos = s.items.filter((v) => v.kind === "video"),
		notes = s.items.filter((v) => category(v) === "note"),
		pendingModules = s.items.filter(
			(v) => category(v) === "module" && !done(v),
		).length,
		work = videos.filter(pending),
		current = videos
			.filter((x) => x.last && !done(x) && !x.skipped)
			.sort((a, b) => b.last - a.last)[0],
		events = s.events.slice().sort((a, b) => startOf(a) - startOf(b)),
		future = events.filter(
			(e) =>
				!e.cancelled &&
				startOf(e) + (e.end ? lengthOf(s, e) * 60000 : 60000) > now,
		),
		next = future[0],
		daily = (d: string) =>
			sum(s.activity.filter((x) => x.date === d).map((x) => x.seconds)),
		week = Array.from({ length: 7 }, (_, i) => add(t, i - 6)),
		weekTotal = sum(week.map(daily)),
		f = forecast(s);
	let streak = 0;
	for (let x = daily(t) ? t : add(t, -1); daily(x) > 0; x = add(x, -1))
		streak++;
	const pref = (patch: Partial<Prefs>) =>
		change((x) => {
			Object.assign(x.prefs, patch);
		});
	const patch = (v: Item, fn: (i: Item) => void) =>
		change((x) => fn(x.items.find((i) => i.id === v.id)!));
	const sync = (
		<button
			type="button"
			onClick={() => {
				void cmd("sync");
				say(p.enabled ? "Checking your course…" : "Enable tracking first");
			}}
		>
			<RefreshCw />{" "}
			{s.sync.started && now - s.sync.started < 600000
				? "Syncing…"
				: "Sync now"}
		</button>
	);
	const toggle = (label: string, key: keyof Prefs) => (
		<label className="switch">
			<input
				type="checkbox"
				checked={!!p[key]}
				onChange={() => pref({ [key]: !p[key] })}
			/>
			{label}
		</label>
	);
	const title = (name: string, action?: ReactNode) => (
		<div className="line">
			<h2>{name}</h2>
			{action}
		</div>
	);
	const empty = (msg: string) => <p className="empty">{msg}</p>;
	const progressBar = (n: number, c = "var(--accent)") => (
		<div className="track">
			<div style={{ width: Math.min(100, n) + "%", background: c }} />
		</div>
	);
	const open = (v: Item) =>
		v.path.length || v.url
			? cmd("open", { id: v.id })
			: chrome.tabs.create({ url: course });
	const greeting =
		"Good " +
		(clock(now) < "12"
			? "morning"
			: clock(now) < "17"
				? "afternoon"
				: "evening") +
		(p.name ? ", " + p.name : "") +
		".";
	const nextBlock = (
		<section className="next">
			{title("Next live class", <Radio />)}
			{next ? (
				<>
					<small style={{ color: color(next.subject) }}>
						{next.subject} · {pretty(next.date)} at {time12(next.start)} IST
					</small>
					<h3>{next.title || next.type}</h3>
					<p>
						{next.teacher}{" "}
						{startOf(next) <= now
							? "Live now"
							: "In " + duration((startOf(next) - now) / 1000)}{" "}
						·{" "}
						{p.notifications && !next.muted && !p.muted.includes(next.subject)
							? "Reminders on"
							: "Muted"}
					</p>
					<button
						type="button"
						className="primary"
						onClick={() => chrome.tabs.create({ url: live })}
					>
						Join class <ArrowUpRight />
					</button>
				</>
			) : (
				<>
					{empty("No upcoming class confirmed.")}
					<button type="button" onClick={() => go("Timetable")}>
						Review timetable <ChevronRight />
					</button>
				</>
			)}
		</section>
	);
	const resume = (
		<section>
			{title("Continue watching", <PlaySquare />)}
			{current ? (
				<>
					<small>
						{current.subject} · {current.chapter}
					</small>
					<h3>{current.title}</h3>
					{progressBar(displayProgress(current), color(current.subject))}
					<p>
						{displayProgress(current)}% position · {duration(current.position)}{" "}
						of {duration(current.duration)}
					</p>
					<div className="row">
						<button type="button" onClick={() => open(current)}>
							Resume <ArrowUpRight />
						</button>
						<button
							type="button"
							onClick={() => patch(current, (x) => correct(x, 100))}
						>
							<Check /> Complete
						</button>
					</div>
				</>
			) : (
				<>
					{empty("Your last unfinished lecture will appear here.")}
					<button type="button" onClick={() => go("Lecture Library")}>
						Browse lectures
					</button>
				</>
			)}
		</section>
	);
	const inbox = (
		<>
			{s.history.slice(0, popup ? 3 : 500).map((n) => (
				<div key={n.id} className="event">
					<button
						type="button"
						className="plain"
						onClick={() => cmd("answer", { id: n.id, action: "open" })}
					>
						{n.read ? "" : "● "}
						{n.title}
						<small>{n.message}</small>
					</button>
					{!n.read && (
						<div className="row">
							{n.lesson && (
								<button
									type="button"
									onClick={() => cmd("answer", { id: n.id, action: "later" })}
								>
									Snooze 5m
								</button>
							)}
							<button
								type="button"
								onClick={() => cmd("answer", { id: n.id, action: "dismiss" })}
							>
								Dismiss
							</button>
						</div>
					)}
				</div>
			))}
		</>
	);
	if (popup)
		return (
			<main className="popup">
				<div className="line">
					<strong>
						<img alt="" src="logo.svg" width="26" /> Meridian
					</strong>
					{sync}
				</div>
				<h2>{greeting}</h2>
				<p>
					{duration(daily(t))} studied · {work.length} pending · Tasks due{" "}
					{s.tasks.filter((x) => !x.done && x.date <= t).length}
				</p>
				{s.history.length > 0 && (
					<details>
						<summary>Reminders</summary>
						{inbox}
					</details>
				)}
				{resume}
				{nextBlock}
				<div className="line">
					{toggle("Tracking", "enabled")}
					{toggle("Reminders", "notifications")}
				</div>
				<button
					type="button"
					className="primary wide"
					onClick={() => go("Dashboard")}
				>
					Open dashboard <ArrowUpRight />
				</button>
				{toast && <aside>{toast}</aside>}
			</main>
		);
	const cards = (
		<div className="cards">
			{subjects.map((subject) => {
				const a = videos.filter((v) => v.subject === subject),
					b = notes.filter((v) => v.subject === subject),
					n = a.filter(done).length,
					total = a.length + b.length,
					percent = total ? ((n + b.filter(done).length) / total) * 100 : 0;
				return (
					<button
						type="button"
						className="subject"
						key={subject}
						onClick={() => go(subject)}
						style={{ "--tone": color(subject) } as React.CSSProperties}
					>
						<Art sub={subject} />
						<h3>{subject}</h3>
						<div className="line">
							<small>
								{n} of {a.length} lectures
							</small>
							<b>{total ? Math.floor(percent) + "%" : "—"}</b>
						</div>
						{progressBar(percent, color(subject))}
						<p>
							{a.filter(pending).length} pending · {b.filter(done).length}/
							{b.length} notes
						</p>
						<small>
							{a.filter((x) => x.last).sort((x, y) => y.last - x.last)[0]
								?.chapter || "View chapters"}{" "}
							›
						</small>
					</button>
				);
			})}
		</div>
	);
	const batch = (list: Item[], percent: number) =>
		change((x) => {
			const rows = x.items.filter((i) => list.some((v) => v.id === i.id));
			x.undo = structuredClone(rows);
			for (const v of rows)
				if (v.kind === "note") markNote(v, percent ? "Read" : "Not opened");
				else correct(v, percent);
			pick([]);
			say("Updated " + rows.length + " records");
		});
	const detail = subjects.find((x) => x === path[0]);
	const expand = (
		<div className="row">
			{[true, false].map((open) => (
				<button
					key={String(open)}
					type="button"
					onClick={(e) =>
						e.currentTarget
							.closest("section")
							?.querySelectorAll("details.tree")
							.forEach((a) => {
								(a as HTMLDetailsElement).open = open;
							})
					}
				>
					{open ? "Expand all" : "Collapse all"}
				</button>
			))}
		</div>
	);
	const library = (kind: string) => {
		const scoped = [
			"My Subjects",
			"Notes",
			"Lecture Library",
			"Backlogs",
		].includes(page);
		const [subject, chapter, resourceKind] = path;
		const all = s.items.filter(
			(i) =>
				(kind === "both" || i.kind === kind) &&
				(!scoped ||
					((!subject || i.subject === subject) &&
						(!chapter || i.chapter === chapter) &&
						(!resourceKind || category(i) === resourceKind))) &&
				(!sub || i.subject === sub) &&
				[i.title, i.chapter, i.subject]
					.join(" ")
					.toLowerCase()
					.includes(q.toLowerCase()) &&
				(page !== "Backlogs" || pending(i)) &&
				(page !== "Revision" || i.review || i.revisions.length),
		);
		const rows = all
			.filter(
				(i) =>
					filter === "All" ||
					(filter === "Pending" && pending(i)) ||
					(filter === "Complete" && done(i)) ||
					(filter === "Unknown" && i.manual === null && !i.study && !done(i)) ||
					(filter === "Bookmarks" && i.bookmark) ||
					(filter === "Overdue" && overdue(s, i)) ||
					(filter === "In progress" && progress(i) > 0 && !done(i)) ||
					(filter === "Skipped" && i.skipped) ||
					(filter === "Revision" && i.review),
			)
			.sort((a, b) =>
				sort === "Newest"
					? b.release.localeCompare(a.release)
					: sort === "Priority"
						? b.priority - a.priority
						: a.title.localeCompare(b.title, "en", { numeric: true }),
			);
		const targets = selected.length
			? rows.filter((v) => selected.includes(v.id))
			: rows;
		const leaf = (
			<section className={p.compact ? "compact" : ""}>
				<div className="row">
					<input
						placeholder="Search chapters and titles"
						value={q}
						onChange={(e) => search(e.target.value)}
					/>
					{!scoped && !detail && (
						<select
							value={sub}
							onChange={(e) => select(e.target.value as Subject)}
						>
							<option value="">All subjects</option>
							{subjects.map((x) => (
								<option key={x}>{x}</option>
							))}
						</select>
					)}
					<select value={filter} onChange={(e) => choose(e.target.value)}>
						{[
							"All",
							"Unknown",
							"Pending",
							"Complete",
							"Bookmarks",
							"Overdue",
							"In progress",
							"Skipped",
							"Revision",
						].map((x) => (
							<option key={x}>{x}</option>
						))}
					</select>
					<select value={sort} onChange={(e) => order(e.target.value)}>
						{["Chapter", "Newest", "Priority"].map((x) => (
							<option key={x}>{x}</option>
						))}
					</select>
					{toggle("Compact", "compact")}
					<button type="button" onClick={() => show("Add resource")}>
						<Plus /> Add
					</button>
				</div>
				<div className="row">
					<small>
						{selected.length
							? selected.length + " selected"
							: rows.length + " shown"}
					</small>
					<button
						type="button"
						disabled={!targets.length}
						onClick={() => batch(targets, 100)}
					>
						Complete {selected.length ? "selected" : "all shown"}
					</button>
					<button
						type="button"
						disabled={!targets.length}
						onClick={() => batch(targets, 0)}
					>
						Mark pending
					</button>
					<button
						type="button"
						disabled={!s.undo.length}
						onClick={() =>
							change((x) => {
								for (const v of x.undo) {
									const i = x.items.find((y) => y.id === v.id);
									if (i)
										Object.assign(i, {
											manual: v.manual,
											beforeComplete: v.beforeComplete,
											baseline: v.baseline,
											read: v.read,
											completed: v.completed,
											skipped: v.skipped,
										});
								}
								x.undo = [];
							})
						}
					>
						Undo bulk
					</button>
				</div>
				{(q || sub || filter !== "All") && (
					<div className="row">
						<small>
							{[sub, q, filter !== "All" ? filter : ""]
								.filter(Boolean)
								.join(" · ")}
						</small>
						<button
							type="button"
							onClick={() => {
								search("");
								select("");
								choose("All");
								pick([]);
							}}
						>
							Clear search and filters
						</button>
					</div>
				)}
				{!rows.length &&
					empty(
						q || sub || filter !== "All"
							? "No matches. Clear the filters to see all resources."
							: page === "Revision"
								? "No revisions scheduled or recorded. Choose a review date in the library or add a resource here."
								: page === "Backlogs"
									? "No confirmed pending work."
									: "No resources yet. Sync your course or add one.",
					)}
				{!scoped && rows.length > 0 && expand}
				{Object.entries(Object.groupBy(rows, (i) => i.subject)).map(
					([subject, list]) => (
						<details className={scoped ? "flat" : "tree"} key={subject} open>
							<summary>
								{subject} · {list!.length}
							</summary>
							{Object.entries(Object.groupBy(list!, (i) => i.chapter)).map(
								([chapter, chapterItems]) => (
									<details
										className={scoped ? "flat" : "tree"}
										key={chapter}
										open
									>
										<summary>
											{chapter} · {chapterItems!.filter(done).length}/
											{chapterItems!.length}
										</summary>
										{Object.entries(
											Object.groupBy(chapterItems!, (i) => i.kind),
										).map(([kind, items]) => (
											<details
												className={scoped ? "flat" : "tree"}
												key={kind}
												open
											>
												<summary>
													{groupName(kind)} · {items!.length}
												</summary>
												{items!.map((v, i) => (
													<div className="item" key={v.id}>
														<input
															aria-label={"Select " + v.title}
															type="checkbox"
															checked={selected.includes(v.id)}
															onChange={() =>
																pick(
																	selected.includes(v.id)
																		? selected.filter((x) => x !== v.id)
																		: [...selected, v.id],
																)
															}
														/>
														<button
															type="button"
															className="plain grow"
															onClick={() => show(v.id)}
														>
															<b>{v.title}</b>
															<small>{groupName(category(v))}</small>
															<small>
																{v.kind === "note"
																	? v.read
																	: v.skipped
																		? "Skipped"
																		: done(v)
																			? "Completed"
																			: pending(v) || v.last > 0
																				? v.last && v.duration
																					? displayProgress(v) + "% position"
																					: Math.floor(progress(v)) +
																						"% watched"
																				: "Unknown"}{" "}
																·{" "}
																{v.kind === "video"
																	? (v.duration
																			? duration(remaining(v)) + " unwatched"
																			: "Duration unknown") +
																		" · " +
																		(v.manual !== null
																			? "Manual baseline"
																			: "Tracked")
																	: v.revisions.length + " revisions"}{" "}
																{v.review && " · Review " + v.review}{" "}
																{v.release.slice(0, 10)}
															</small>
															{progressBar(
																displayProgress(v),
																color(v.subject),
															)}
														</button>
														{v.kind === "video" ? (
															<button
																type="button"
																title="Complete through this lecture"
																onClick={() =>
																	batch(
																		items!
																			.slice(0, i + 1)
																			.filter((a) => a.kind === "video"),
																		100,
																	)
																}
															>
																Through here
															</button>
														) : (
															<select
																value={v.read}
																aria-label={"Status of " + v.title}
																onChange={(e) => {
																	const status = e.currentTarget
																		.value as Item["read"];
																	void patch(v, (x) => markNote(x, status));
																}}
															>
																{[
																	"Not opened",
																	"Opened",
																	"Read",
																	"Revised",
																].map((a) => (
																	<option key={a}>{a}</option>
																))}
															</select>
														)}
														<button
															type="button"
															title="Bookmark"
															className={v.bookmark ? "active" : ""}
															onClick={() =>
																patch(v, (x) => {
																	x.bookmark = !x.bookmark;
																})
															}
														>
															<Bookmark />
														</button>
														<button
															type="button"
															title="Toggle completion"
															className={done(v) ? "active" : ""}
															onClick={() =>
																patch(v, (x) =>
																	x.kind === "note"
																		? markNote(
																				x,
																				done(v) ? "Not opened" : "Read",
																			)
																		: toggleDone(x),
																)
															}
														>
															<Check />
														</button>
														<button type="button" onClick={() => open(v)}>
															Open <ArrowUpRight />
														</button>
													</div>
												))}
											</details>
										))}
									</details>
								),
							)}
						</details>
					),
				)}
			</section>
		);
		if (!scoped) return leaf;
		return (
			<Browse
				page={page}
				path={path}
				items={s.items.filter(
					(i) =>
						(kind === "both" || i.kind === kind) &&
						(page !== "Backlogs" || pending(i)),
				)}
				color={color}
				art={(subject) => <Art sub={subject} />}
				leaf={leaf}
				tools={
					!chapter && page !== "Backlogs" ? (
						<button type="button" onClick={() => show("Add resource")}>
							<Plus /> Add
						</button>
					) : null
				}
			/>
		);
	};
	const field = (
		label: string,
		key: keyof Prefs,
		type = "number",
		min = 0,
		max = 1440,
	) => (
		<label>
			{label}
			<input
				key={String(p[key])}
				type={type}
				min={min}
				max={max}
				step="any"
				defaultValue={String(p[key])}
				onBlur={(e) => {
					const el = e.target;
					if (el.checkValidity() && (el.value || type === "text"))
						void pref({
							[key]: type === "number" ? Number(el.value) : el.value,
						});
				}}
			/>
		</label>
	);
	const flags = (key: "muted" | "priorities") => (
		<div className="row">
			{subjects.map((x) => (
				<button
					type="button"
					key={x}
					className={p[key].includes(x) ? "active" : ""}
					onClick={() =>
						pref({
							[key]: p[key].includes(x)
								? p[key].filter((a) => a !== x)
								: [...p[key], x],
						})
					}
				>
					{x}
				</button>
			))}
		</div>
	);
	const numbers = (key: "alerts" | "intervals", label: string) => (
		<label>
			{label}
			<input
				defaultValue={p[key].join(", ")}
				onBlur={(e) => {
					const a = e.target.value.split(",").map(Number);
					if (
						a.every(
							(v) =>
								Number.isInteger(v) &&
								v >= (key === "alerts" ? 0 : 1) &&
								v <= 1440,
						)
					)
						void pref({ [key]: a });
				}}
			/>
		</label>
	);
	const reminders = (
		<section>
			{title("Reminders · IST", toggle("Enabled", "notifications"))}
			<div className="row">
				<label className="switch">
					<input
						type="checkbox"
						checked={p.smart !== false}
						onChange={() => pref({ smart: p.smart === false })}
					/>
					Floating alerts and extra reminders at 5 min, 1 min, start and 5 min
					late
				</label>
				<label>
					Chime volume · {p.volume ?? 0}%
					<input
						type="range"
						min="0"
						max="100"
						value={p.volume ?? 0}
						onChange={(e) => pref({ volume: +e.target.value })}
					/>
				</label>
				{numbers("alerts", "Minutes before class")}
				{field("Quiet from", "quietStart", "time")}
				{field("Until", "quietEnd", "time")}
				{field("Morning briefing", "brief", "time")}
				{field("Evening summary", "summary", "time")}
			</div>
			<ReminderAccess />
			<p>Mute subjects</p>
			{flags("muted")}
			<button type="button" onClick={() => cmd("test")}>
				Test notification
			</button>
			<p>
				Chrome must be running. Windows notification settings and Focus can
				silence alerts.
			</p>
		</section>
	);
	const capacity = (
		<section>
			{title("Study preferences")}
			<div className="row">
				{field("Hours per day", "hours", "number", 0, 24)}
				{field("Playback speed", "speed", "number", 0.25, 5)}
				{field("Clear by", "target", "date")}
				{field("Incoming min/day", "incoming")}
				{field("Homework min", "homework")}
				{field("Revision min", "revision")}
				{field("Session min", "session", "number", 5, 240)}
				{field("Break min", "pause")}
				{field("Reserve per live class (min)", "liveMinutes", "number", 1, 600)}
				{field("Start", "begin", "time")}
				{field("Finish", "stop", "time")}
			</div>
			<p>Rest days</p>
			<div className="row">
				{"Sun Mon Tue Wed Thu Fri Sat".split(" ").map((x, i) => (
					<button
						type="button"
						key={x}
						className={p.rest.includes(i) ? "active" : ""}
						onClick={() =>
							pref({
								rest: p.rest.includes(i)
									? p.rest.filter((a) => a !== i)
									: [...p.rest, i],
							})
						}
					>
						{x}
					</button>
				))}
			</div>
			<p>Prioritise</p>
			{flags("priorities")}
		</section>
	);
	const backlog = (
		<section>
			{title(
				"Clearance estimate",
				<button type="button" onClick={() => go("Study Planner")}>
					Plan sessions
				</button>,
			)}
			<h3>
				{f.unknown
					? f.unknown + " durations needed"
					: f.eta
						? pretty(f.eta)
						: work.length
							? "No feasible date"
							: "No confirmed backlog"}
			</h3>
			<p>
				{duration(f.minutes * 60)} known video · {duration(f.adjusted * 60)} at{" "}
				{p.speed}× · {Math.round(f.net)} min net capacity/day
			</p>
			{!f.unknown && work.length > 0 && (
				<p>
					{Math.ceil(f.daily)} min/day · {f.perDay} lectures/day.{" "}
					{f.short > 0
						? "Increase available time by " +
							Math.ceil(f.short / Math.max(1, f.studyDays)) +
							" min per study day or move your target."
						: ""}
				</p>
			)}
		</section>
	);
	const upload = (
		<label>
			Fallback image
			<input
				type="file"
				accept="image/png,image/jpeg,image/webp"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (!file) return;
					const reader = new FileReader();
					reader.onload = () => cmd("image", { data: reader.result });
					reader.readAsDataURL(file);
				}}
			/>
		</label>
	);
	const scans = (
		<section>
			{title("Timetable sync", sync)}
			<p>
				{s.sync.timetable} · {s.scans.length} unique images
			</p>
			<div className="row">
				<button type="button" onClick={() => cmd("original")}>
					Open & sync original <ArrowUpRight />
				</button>
				{upload}
			</div>
			{s.scans
				.filter((x) => !x.accepted)
				.map((scan) => (
					<details open={scan.drafts.length > 0} key={scan.hash}>
						<summary>
							{scan.info} · {pretty(date(scan.received))}
						</summary>
						{scan.drafts.map((e) => (
							<div className="item" key={e.id}>
								<button type="button" onClick={() => edit(e)}>
									{e.date} · {time12(e.start)} · {e.subject} · {e.title}
								</button>
								<small>
									{events
										.filter(
											(v) =>
												v.date === e.date &&
												v.subject === e.subject &&
												v.start !== e.start &&
												v.title === e.title,
										)
										.map(
											(v) => time12(v.start) + " → " + time12(e.start) + " · ",
										)}
									{e.confidence}% ·{" "}
									{e.confidence < 90 ? "Verify date & time" : "Review"}
								</small>
								<button
									type="button"
									onClick={() =>
										change((x) => {
											const a = x.scans.find((z) => z.hash === scan.hash)!;
											a.drafts = a.drafts.filter((v) => v.id !== e.id);
										})
									}
								>
									Exclude
								</button>
							</div>
						))}
						<details>
							<summary>OCR text</summary>
							<pre>{scan.lines.join("\n")}</pre>
						</details>
						<button
							type="button"
							className="primary"
							onClick={() =>
								change((x) => {
									const a = x.scans.find((z) => z.hash === scan.hash)!;
									const changes = accept(x, a.drafts);
									a.accepted = true;
									plan(x);
									return changes;
								}).then((changes) => {
									say(changes.length + " future changes saved");
									void cmd("confirmed", { changes });
								})
							}
						>
							{scan.drafts.length ? "Confirm future entries" : "Dismiss"}
						</button>
					</details>
				))}
		</section>
	);
	const event = (e: Lesson) => (
		<button
			type="button"
			key={e.id}
			className="event"
			style={{ borderLeftColor: color(e.subject) }}
			onClick={() => edit(e)}
		>
			<b>
				{time12(e.start)} {e.end && "– " + time12(e.end)} · {e.subject}
			</b>
			<small>
				{e.cancelled ? "Cancelled" : e.title || e.type} {e.teacher} {e.changed}{" "}
				{conflict(s, e) ? " · Conflict" : ""} {e.muted ? " · Muted" : ""}
			</small>
		</button>
	);
	const days =
		view === "Month"
			? new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate()
			: view === "Day"
				? 1
				: view === "Agenda"
					? 14
					: 7;
	const first =
		view === "Month"
			? d.slice(0, 8) + "01"
			: view === "Week"
				? add(d, -((weekday(d) + 6) % 7))
				: d;
	const cal = (
		<section className="lectureCalendar">
			{title(
				"Lectures · IST",
				<button
					type="button"
					className="primary"
					onClick={() => edit(blankLesson("Physics", d))}
				>
					<Plus /> Class
				</button>,
			)}
			<div className="row">
				{["Day", "Week", "Month", "Agenda"].map((x) => (
					<button
						type="button"
						key={x}
						className={view === x ? "active" : ""}
						onClick={() => viewAs(x)}
					>
						{x}
					</button>
				))}
				<button type="button" onClick={() => day(add(first, -1))}>
					‹
				</button>
				<input
					type="date"
					value={d}
					onChange={(e) => e.target.value && day(e.target.value)}
				/>
				<button type="button" onClick={() => day(add(first, days))}>
					›
				</button>
				<button type="button" onClick={() => day(t)}>
					Today
				</button>
			</div>
			<div className={view === "Week" || view === "Month" ? "grid7" : ""}>
				{(view === "Month" || view === "Week") &&
					["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
						<b key={x}>{x}</b>
					))}
				{view === "Month" &&
					["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
						.slice(0, (weekday(first) + 6) % 7)
						.map((x) => <span aria-hidden="true" key={"pad" + x} />)}
				{Array.from({ length: days }, (_, i) => {
					const dt = add(first, i);
					return (
						<div key={dt} className={"day " + (dt === t ? "today" : "")}>
							<small>
								{pretty(dt)} {dt === t && time12(clock(now))}
							</small>
							{events
								.filter(
									(e) =>
										e.date === dt &&
										!e.cancelled &&
										e.type !== "Test" &&
										e.type !== "Exam",
								)
								.map(event)}
						</div>
					);
				})}
			</div>
		</section>
	);
	function move(task: Task, start: string) {
		const candidate = { ...task, start, date: d, locked: !!start, auto: false };
		if (conflict(s!, candidate)) {
			say("Time conflict · choose another slot");
			return;
		}
		void change((x) =>
			Object.assign(x.tasks.find((a) => a.id === task.id)!, candidate),
		);
	}
	const timeline = (dt: string, full = false) => {
		const items = [
			...events.filter((e) => e.date === dt && !e.cancelled),
			...s.tasks.filter(
				(v) => v.date === dt || (full && v.date < dt && !v.done),
			),
		].sort((a, b) => (a.start || "99").localeCompare(b.start || "99"));
		return (
			<section>
				{title(
					dt === t ? "Today’s timeline" : pretty(dt),
					full ? (
						<button type="button" onClick={() => change((x) => plan(x, dt))}>
							Regenerate
						</button>
					) : (
						<button type="button" onClick={() => go("Study Planner")}>
							Planner <ChevronRight />
						</button>
					),
				)}
				{items.length === 0 && empty("No sessions scheduled.")}
				{items.map((x) =>
					"minutes" in x ? (
						<fieldset
							key={x.id}
							className="item"
							draggable={full && !x.locked}
							onDragStart={(e) => e.dataTransfer.setData("text/plain", x.id)}
						>
							<input
								type="checkbox"
								checked={x.done}
								aria-label="Done"
								onChange={() =>
									change((y) => {
										y.tasks.find((a) => a.id === x.id)!.done = !x.done;
									})
								}
							/>
							<span className="grow">
								<b>
									{time12(x.start) || "Unscheduled"} · {x.title}
								</b>
								<small>
									{x.kind} · {x.minutes} min {conflict(s, x) && " · Conflict"}
								</small>
							</span>
							{full && (
								<>
									<input
										type="time"
										value={x.start}
										onChange={(e) => move(x, e.target.value)}
									/>
									<button
										type="button"
										onClick={() =>
											change((y) => {
												y.tasks.find((a) => a.id === x.id)!.locked = !x.locked;
											})
										}
									>
										{x.locked ? "Unlock" : "Lock"}
									</button>
									<button
										type="button"
										title="Remove"
										onClick={() =>
											change((y) => {
												y.tasks = y.tasks.filter((v) => v.id !== x.id);
											})
										}
									>
										<X />
									</button>
								</>
							)}
						</fieldset>
					) : (
						event(x)
					),
				)}
				{full && (
					<div className="row">
						{Array.from({ length: 24 }, (_, i) => i)
							.filter(
								(i) => i * 60 >= minute(p.begin) && i * 60 < minute(p.stop),
							)
							.map((i) => (
								<fieldset
									key={i}
									className="slot"
									onDragOver={(e) => e.preventDefault()}
									onDrop={(e) => {
										const id = e.dataTransfer.getData("text/plain");
										const task = s.tasks.find((a) => a.id === id && !a.locked);
										if (task) move(task, String(i).padStart(2, "0") + ":00");
									}}
								>
									{time12(i + ":00")}
								</fieldset>
							))}
					</div>
				)}
			</section>
		);
	};
	const subjectSelect = (
		<select
			name="subject"
			defaultValue={lesson?.subject || detail || subjects[0]}
		>
			{subjects.map((x) => (
				<option key={x}>{x}</option>
			))}
		</select>
	);
	const addForm = (kind: string) => (
		<form
			className="row"
			onSubmit={(e) => {
				e.preventDefault();
				const form = e.currentTarget,
					data = new FormData(form),
					value = (key: string) => String(data.get(key) || "").trim(),
					subject = value("subject") as Subject,
					name = value("name");
				if (!name) return;
				void change((x) => {
					if (kind === "Exam")
						x.exams.push({
							id: uid(),
							title: name,
							type: value("type"),
							subject,
							date: value("date"),
							chapters: value("chapters")
								.split(",")
								.map((v) => v.trim())
								.filter(Boolean),
							ready: [],
						});
					else if (kind === "Resource") {
						const v = resource(
							subject,
							value("chapter"),
							name,
							value("type") as Item["kind"],
						);
						v.duration = Number(value("minutes")) * 60;
						if (page === "Revision") v.review = t;
						if (!x.items.some((i) => i.id === v.id)) x.items.push(v);
						else say("Resource already exists");
					} else
						x.tasks.push({
							...makeTask(
								subject,
								name,
								value("type"),
								Number(value("minutes")),
							),
							date: d,
						});
				});
				form.reset();
				show("");
			}}
		>
			{subjectSelect}
			<input required name="name" placeholder={kind + " title"} />
			<select
				name="type"
				defaultValue={
					kind === "Resource" && (page === "Notes" || path[2] === "note")
						? "note"
						: undefined
				}
			>
				{(kind === "Exam"
					? ["School", "GUJCET"]
					: kind === "Resource"
						? ["video", "note"]
						: ["Homework", "Revision", "Reading", "Break", "Other"]
				).map((a) => (
					<option key={a}>{a}</option>
				))}
			</select>
			{kind === "Exam" ? (
				<>
					<input required name="date" type="date" />
					<input name="chapters" placeholder="Chapters, comma separated" />
				</>
			) : (
				<>
					{kind === "Resource" && (
						<input
							name="chapter"
							required
							placeholder="Chapter"
							defaultValue={path[1] || ""}
						/>
					)}
					<label>
						Minutes
						<input
							name="minutes"
							type="number"
							min={kind === "Resource" ? 0 : 1}
							max={1440}
							defaultValue={kind === "Resource" ? 0 : 30}
							required
						/>
					</label>
				</>
			)}
			<button type="submit" className="primary">
				Add {kind.toLowerCase()}
			</button>
		</form>
	);
	const exams = (
		<section>
			{title("Exams")}
			{addForm("Exam")}
			{s.exams.map((e) => (
				<details key={e.id} open>
					<summary>
						{e.title} · {e.type} · {Math.round((at(e.date) - at(t)) / dayMs)}{" "}
						days · {e.ready.length}/{e.chapters.length} ready
					</summary>
					{e.chapters.map((c) => (
						<label className="switch" key={c}>
							<input
								type="checkbox"
								checked={e.ready.includes(c)}
								onChange={() =>
									change((x) => {
										x.exams.find((i) => i.id === e.id)!.ready =
											e.ready.includes(c)
												? e.ready.filter((i) => i !== c)
												: [...e.ready, c];
									})
								}
							/>
							{c}
						</label>
					))}
					<button
						type="button"
						onClick={() =>
							change((x) => {
								x.exams = x.exams.filter((i) => i.id !== e.id);
							})
						}
					>
						Remove exam
					</button>
				</details>
			))}
		</section>
	);
	const span = Math.max(0, Math.floor((at(to) - at(from)) / dayMs) + 1);
	const period = s.activity.filter((x) => x.date >= from && x.date <= to);
	const chart = (days: string[]) => {
		const max = Math.max(1, ...days.map(daily));
		return (
			<section>
				{title("Study activity", <b>{duration(sum(days.map(daily)))}</b>)}
				<div className="bars">
					{days.map((dt) => (
						<div key={dt} title={pretty(dt) + " · " + duration(daily(dt))}>
							<i
								style={{ height: Math.max(2, (daily(dt) / max) * 100) + "%" }}
							/>
							<small>{days.length <= 10 ? pretty(dt).slice(0, 3) : ""}</small>
						</div>
					))}
				</div>
				<p>Measured playback · IST</p>
			</section>
		);
	};
	const analytics = (
		<>
			<section>
				<div className="row">
					{[
						"Today",
						"Yesterday",
						"7 days",
						"30 days",
						"This month",
						"All time",
					].map((v, i) => (
						<button
							type="button"
							key={v}
							onClick={() => {
								since(
									[
										t,
										add(t, -1),
										add(t, -6),
										add(t, -29),
										t.slice(0, 8) + "01",
										date(s.first),
									][i],
								);
								until(i === 1 ? add(t, -1) : t);
							}}
						>
							{v}
						</button>
					))}
					<input
						type="date"
						value={from}
						max={to}
						onChange={(e) => e.target.value && since(e.target.value)}
					/>
					<input
						type="date"
						min={from}
						value={to}
						onChange={(e) => e.target.value && until(e.target.value)}
					/>
				</div>
				<h3>
					{duration(sum(period.map((x) => x.seconds)))} studied ·{" "}
					{duration(sum(period.map((x) => x.seconds)) / Math.max(1, span))}{" "}
					daily average
				</h3>
				<p>
					{duration(Math.max(0, sum(period.map((x) => x.media - x.seconds))))}{" "}
					saved by playback speed ·{" "}
					{
						s.items.filter(
							(i) =>
								i.completed &&
								date(i.completed) >= from &&
								date(i.completed) <= to,
						).length
					}{" "}
					completions including manual ·{" "}
					{sum(
						s.items.map(
							(i) =>
								i.revisions.filter((n) => date(n) >= from && date(n) <= to)
									.length,
						),
					)}{" "}
					reviews
				</p>
				{subjects.map((x) => (
					<div key={x} className="item">
						<span>{x}</span>
						<b>
							{duration(
								sum(
									period.filter((a) => a.subject === x).map((a) => a.seconds),
								),
							)}
						</b>
					</div>
				))}
				<p>Activity by hour · hover for duration</p>
				<div className="heat">
					{Array.from({ length: 24 }, (_, i) => {
						const seconds = sum(
							period.filter((x) => x.hour === i).map((x) => x.seconds),
						);
						return (
							<i
								key={String(i)}
								title={i + ":00 · " + duration(seconds)}
								style={{ opacity: 0.15 + Math.min(0.85, seconds / 3600) }}
							/>
						);
					})}
				</div>
			</section>
			{chart(
				Array.from({ length: Math.min(366, span) }, (_, i) =>
					add(to, i + 1 - Math.min(366, span)),
				),
			)}
			<section>
				{title("Consistency · last 84 days")}
				<div className="heat">
					{Array.from({ length: 84 }, (_, i) => {
						const dt = add(t, i - 83);
						return (
							<i
								key={dt}
								title={dt + " · " + duration(daily(dt))}
								style={{ opacity: 0.15 + Math.min(0.85, daily(dt) / 7200) }}
							/>
						);
					})}
				</div>
				<p>Pending lectures by recorded day</p>
				{Object.entries(s.trend)
					.filter(([dt]) => dt >= from && dt <= to)
					.map(([k, v]) => (
						<small key={k}>
							{k} · {v}　
						</small>
					))}
			</section>
			{backlog}
		</>
	);
	const backup = (
		<section>
			{title("Local data")}
			<div className="row">
				<button
					type="button"
					onClick={() => {
						download("Meridian-" + t + ".json", JSON.stringify(s));
						void pref({ backup: Date.now() });
					}}
				>
					Back up JSON
				</button>
				<button
					type="button"
					onClick={() =>
						download(
							"Meridian.csv",
							[
								"Subject,Chapter,Title,Kind,Percent,Study seconds,Status",
								...s.items.map((i) =>
									[
										i.subject,
										i.chapter,
										i.title,
										i.kind,
										progress(i),
										i.study,
										i.kind === "note"
											? i.read
											: done(i)
												? "Completed"
												: pending(i)
													? "Pending"
													: "Unknown",
									]
										.map(
											(a) =>
												'"' +
												String(a)
													.replace(/^[=+@-]/, "'$&")
													.replaceAll('"', '""') +
												'"',
										)
										.join(","),
								),
							].join("\r\n"),
						)
					}
				>
					Export CSV
				</button>
				<label>
					Restore JSON
					<input
						type="file"
						accept=".json"
						onChange={async (e) => {
							try {
								const data = restore(
									JSON.parse(await e.target.files![0].text()),
								);
								if (confirm("Replace all local data with this backup?"))
									await change((x) => Object.assign(x, data));
							} catch {
								say("Cannot restore this backup");
							}
						}}
					/>
				</label>
			</div>
			<div className="row">
				{[...subjects, "Everything"].map((v) => (
					<button
						type="button"
						key={v}
						onClick={() => {
							if (
								confirm("Permanently reset " + v + "? Export a backup first.")
							)
								void change((x) => {
									if (v === "Everything") {
										Object.assign(x, fresh());
										go("Dashboard");
										return;
									}
									for (const k of [
										"items",
										"events",
										"tasks",
										"activity",
										"exams",
									] as const)
										x[k].splice(
											0,
											x[k].length,
											...(x[k].filter((i) => i.subject !== v) as never[]),
										);
									x.undo = [];
								});
						}}
					>
						Reset {v}
					</button>
				))}
			</div>
		</section>
	);
	const status = (
		<section>
			{title("Course coverage", sync)}
			<p>
				{s.sync.message} ·{" "}
				{s.sync.last
					? pretty(date(s.sync.last)) + " " + time12(clock(s.sync.last))
					: "No finished sync"}
			</p>
			<p>
				Expand a subject to browse its chapters. Removing coverage hides it here
				only. Study history stays in the library.
			</p>
			{expand}
			{subjects.map((subject) => {
				const hidden = s.sync.hidden || [];
				const hide = (key: string) =>
					change((x) => {
						x.sync.hidden = [...new Set([...(x.sync.hidden || []), key])];
					});
				if (hidden.includes(subject)) return null;
				const list = s.items.filter(
					(i) =>
						i.subject === subject &&
						!hidden.includes(subject + " / " + i.chapter),
				);
				return (
					<details className="tree" key={subject}>
						<summary>
							{subject} · {list.filter((i) => i.kind === "video").length} videos
							· {list.filter((i) => category(i) === "note").length} notes
						</summary>
						<button type="button" onClick={() => hide(subject)}>
							Remove {subject} from coverage
						</button>
						{!list.length &&
							empty(
								"No visible chapters. Check sync or restore hidden sections.",
							)}
						{Object.entries(Object.groupBy(list, (i) => i.chapter)).map(
							([chapter, rows]) => (
								<details key={chapter} className="tree">
									<summary>{chapter}</summary>
									<button
										type="button"
										onClick={() => hide(subject + " / " + chapter)}
									>
										Hide chapter
									</button>
									{categories.map((kind) => {
										const group = rows!
											.filter((i) => category(i) === kind)
											.sort((a, b) =>
												a.title.localeCompare(b.title, "en", { numeric: true }),
											);
										return (
											<details className="tree" key={kind}>
												<summary>
													{groupName(kind)} · {group.length}
												</summary>
												{group.map((i) => (
													<button
														key={i.id}
														type="button"
														className="event"
														onClick={() => show(i.id)}
													>
														{i.title} ·{" "}
														{kind !== "video"
															? i.read
															: done(i)
																? "Completed"
																: displayProgress(i) + "%"}
													</button>
												))}
											</details>
										);
									})}
								</details>
							),
						)}
					</details>
				);
			})}
			{!!s.sync.hidden?.length && (
				<details>
					<summary>Removed from coverage</summary>
					{s.sync.hidden.map((key) => (
						<button
							key={key}
							type="button"
							onClick={() =>
								change((x) => {
									x.sync.hidden = x.sync.hidden?.filter((i) => i !== key);
								})
							}
						>
							Restore {key}
						</button>
					))}
				</details>
			)}
			{s.unmatched.map((a) => (
				<label key={a.url}>
					Match {a.title}
					<select
						value=""
						onChange={(e) => {
							const id = e.target.value;
							if (id)
								void change((x) => {
									x.items.find((i) => i.id === id)!.url = a.url;
									x.unmatched = x.unmatched.filter((i) => i.url !== a.url);
								});
						}}
					>
						<option value="">Choose lecture</option>
						{videos.map((v) => (
							<option key={v.id} value={v.id}>
								{v.subject} · {v.title}
							</option>
						))}
					</select>
				</label>
			))}
		</section>
	);
	const settings = (
		<>
			<section>
				{title(
					"Preferences",
					<button
						type="button"
						onClick={() => {
							void pref({ setup: false, step: 0 });
							go("Dashboard");
						}}
					>
						Run setup
					</button>,
				)}
				<div className="row">
					{field("First name", "name", "text")}
					{field("Manual completion %", "threshold", "number", 1, 100)}
					{field("Grace hours", "grace")}
					{field("Weekly goal (h)", "goal", "number", 1, 168)}
				</div>
				{toggle("Enable tracking", "enabled")}
				{toggle("Player overlay", "overlay")}
				{toggle("Automatic sync", "autoSync")}
				{toggle(
					"Accept high-confidence new time slots after initial confirmation",
					"autoAccept",
				)}
				<p>
					Refresh open course tabs after changing tracking or overlay settings.
				</p>
			</section>
			{reminders}
			{status}
			{backup}
		</>
	);
	const remainingStat = (label: string, items: Item[]) => {
		const left = items.filter((v) => !done(v)).length;
		const percent = items.length ? Math.ceil((100 * left) / items.length) : 0;
		return (
			<div className="remainingStat">
				<Ring value={percent} />
				<div>
					<small>{label} left</small>
					<h3>
						{left} / {items.length}
					</h3>
				</div>
			</div>
		);
	};
	const stats = (
		<section className="stats">
			<div className="remainingPair">
				{remainingStat("Lectures", videos)}
				{remainingStat("Notes", notes)}
			</div>
			{[
				["Known time left", duration(f.minutes * 60)],
				["Studied today", duration(daily(t))],
				["Streak", streak + " days"],
				["Weekly goal", duration(weekTotal) + " / " + p.goal + "h"],
			].map(([a, b]) => (
				<div key={a}>
					<small>{a}</small>
					<h3>{b}</h3>
				</div>
			))}
		</section>
	);
	const home = (
		<>
			<div className="hero">
				<small>NIRBHAY 2026–27　 /　 CLASS 11</small>
				<h1>{greeting}</h1>
				<p>
					{future.filter((x) => x.date === t).length} upcoming classes today ·{" "}
					{work.length} pending lectures ·{" "}
					{pendingModules > 0 && (
						<small>
							{pendingModules} module{pendingModules === 1 ? "" : "s"} pending ·{" "}
						</small>
					)}
					{videos.filter((x) => !pending(x) && !done(x) && !x.skipped).length}{" "}
					unverified
				</p>
			</div>
			{stats}
			<Autopilot s={s} open={open} />
			<div className="two">
				{nextBlock}
				{resume}
			</div>
			{title(
				"My subjects",
				<button type="button" onClick={() => go("My Subjects")}>
					View all <ChevronRight />
				</button>,
			)}
			{cards}
			<div className="two">
				{timeline(t)}
				{chart(week)}
			</div>
			{backlog}
		</>
	);
	const setupSteps = [
		"Connect your course",
		"Confirm subjects",
		"Sync your library",
		"Check your timetable",
		"Set past progress",
		"Set reminders",
		"Your study space",
	];
	const wizard = (
		<>
			<section>
				<small>SETUP　{p.step + 1} / 7　 ·　 NIRBHAY 2026–27</small>
				<h1>{setupSteps[p.step]}</h1>
				{p.step === 0 ? (
					<>
						<p>
							{s.sync.detected
								? "Nirbhay course detected."
								: "Sign in to Next Toppers, then check your course. You can also set up offline."}
						</p>
						<div className="row">
							{field("First name", "name", "text")}
							<button
								type="button"
								onClick={() => chrome.tabs.create({ url: course })}
							>
								Open course
							</button>
							{sync}
						</div>
					</>
				) : p.step === 1 ? (
					<p>{subjects.join("　·　")}</p>
				) : p.step === 4 ? (
					<p>
						Unverified lectures stay out of your backlog. Complete all shown,
						then uncheck the lectures you still need. Select a title for partial
						progress.
					</p>
				) : p.step === 6 ? (
					<p>Your data stays in this browser. Save a JSON backup regularly.</p>
				) : null}
				<div className="row">
					<button
						type="button"
						disabled={!p.step}
						onClick={() => pref({ step: p.step - 1 })}
					>
						Back
					</button>
					<button
						type="button"
						className="primary"
						onClick={() =>
							pref(p.step === 6 ? { setup: true } : { step: p.step + 1 })
						}
					>
						{p.step === 6 ? "Open dashboard" : "Continue"} <ChevronRight />
					</button>
					<button type="button" onClick={() => pref({ setup: true })}>
						Finish later
					</button>
				</div>
			</section>
			{p.step === 2
				? status
				: p.step === 3
					? scans
					: p.step === 4
						? library("both")
						: p.step === 5
							? reminders
							: null}
		</>
	);
	const v = s.items.find((x) => x.id === modal);
	const editor = lesson && (
		<form
			onSubmit={(ev) => {
				ev.preventDefault();
				const fd = new FormData(ev.currentTarget),
					e = {
						...lesson,
						...Object.fromEntries(fd),
						cancelled: fd.has("cancelled"),
						muted: fd.has("muted"),
					} as Lesson;
				if (e.end && e.start >= e.end) {
					say("End must follow start");
					return;
				}
				void change((x) => {
					const draft = x.scans.find(
						(a) =>
							!a.accepted &&
							a.hash === e.source &&
							a.drafts.some((r) => r.id === e.id),
					);
					if (draft) {
						Object.assign(draft.drafts.find((r) => r.id === e.id)!, e);
						return;
					}
					const prev = x.events.find((a) => a.id === e.id);
					if (prev && startOf(prev) < Date.now()) {
						prev.attendance = e.attendance;
						return;
					}
					if (startOf(e) < Date.now()) {
						say("Choose a future start");
						return;
					}
					if (prev)
						Object.assign(prev, e, {
							changed:
								prev.start !== e.start
									? "Moved from " + prev.start
									: prev.changed,
						});
					else x.events.push(e);
					plan(x);
				});
				edit(undefined);
			}}
		>
			{title("Class details")}
			{subjectSelect}
			{(
				[
					"date",
					"start",
					"end",
					"title",
					"teacher",
					"type",
					"attendance",
				] as const
			).map((k) => (
				<label key={k}>
					{k}
					<input
						name={k}
						required={k === "date" || k === "start"}
						type={
							k === "date"
								? "date"
								: k === "start" || k === "end"
									? "time"
									: "text"
						}
						defaultValue={lesson[k]}
					/>
				</label>
			))}
			<label className="switch">
				<input name="muted" type="checkbox" defaultChecked={lesson.muted} />
				Mute reminders
			</label>
			<label className="switch">
				<input
					name="cancelled"
					type="checkbox"
					defaultChecked={lesson.cancelled}
				/>
				Explicitly cancelled
			</label>
			<button type="submit" className="primary">
				Save
			</button>
		</form>
	);
	const content =
		page === "My Subjects" ? (
			<>
				{library("both")}
				{!path.length && (
					<details className="syncPanel">
						<summary>Course coverage & sync</summary>
						{status}
					</details>
				)}
			</>
		) : page === "Lecture Library" ? (
			library("video")
		) : page === "Notes" ? (
			library("note")
		) : page === "Live Classes" ? (
			<>
				{nextBlock}
				{future.map(event)}
			</>
		) : page === "Timetable" || page === "Calendar" ? (
			<>
				<WeekImport
					anchor={d}
					onSaved={(start) => {
						day(start);
						viewAs("Week");
					}}
				/>
				<details className="syncPanel">
					<summary>Course sync & single image · {s.sync.timetable}</summary>
					{scans}
				</details>
				{cal}
			</>
		) : page === "Exams" ? (
			exams
		) : page === "Backlogs" ? (
			<>
				{library("both")}
				{!path.length && (
					<details className="syncPanel">
						<summary>Clearance estimate & study preferences</summary>
						{backlog}
						{capacity}
					</details>
				)}
			</>
		) : page === "Study Planner" ? (
			<>
				<section>
					<input
						type="date"
						value={d}
						onChange={(e) => e.target.value && day(e.target.value)}
					/>
					{addForm("Task")}
				</section>
				{timeline(d, true)}
				<button type="button" onClick={() => go("Exams")}>
					Manage exams
				</button>
				<details className="syncPanel">
					<summary>Study preferences and estimates</summary>
					{capacity}
				</details>
			</>
		) : page === "Revision" ? (
			<>
				<section>
					{toggle("Spaced repetition", "spaced")}
					{numbers("intervals", "Review intervals in days")}
				</section>
				{library("both")}
				<button type="button" onClick={() => go("Exams")}>
					Manage exams
				</button>
			</>
		) : page === "Analytics" ? (
			analytics
		) : page === "Settings" ? (
			settings
		) : !p.setup ? (
			wizard
		) : (
			home
		);
	return (
		<div className={small ? "app mini" : "app"}>
			<nav>
				<strong>
					<img alt="" width="32" src="logo.svg" />
					<span>Meridian</span>
				</strong>
				{routes.map((x, i) => {
					const Icon = icons[i];
					return (
						<button
							type="button"
							title={x}
							key={x}
							className={page === x ? "active" : ""}
							onClick={() => go(x)}
						>
							<Icon />
							<span>{x}</span>
						</button>
					);
				})}
				<footer>
					<small>{s.sync.message}</small>
					<strong>{p.name || "Student"} · XI</strong>
				</footer>
			</nav>
			<main>
				<header>
					<button
						type="button"
						title="Collapse sidebar"
						onClick={() => collapse(!small)}
					>
						<PanelLeft />
					</button>
					<b>{page}</b>
					<small>{pretty(t)}</small>
					<div className="grow" />
					<button type="button" onClick={() => show("Search")}>
						<Search /> Search　Ctrl K
					</button>
					{sync}
					<button
						type="button"
						title="Theme"
						onClick={() => pref({ light: !p.light })}
					>
						{p.light ? <Moon /> : <Sun />}
					</button>
					<button
						type="button"
						title="Notifications"
						onClick={() => show("Notifications")}
					>
						<Bell />
					</button>
					<button type="button" title="Settings" onClick={() => go("Settings")}>
						<Settings />
					</button>
				</header>
				<article key={JSON.stringify(parts)}>{content}</article>
			</main>
			{(lesson || modal) && (
				<div className="shade">
					<section role="dialog">
						<button
							type="button"
							className="close"
							onClick={() => {
								edit(undefined);
								show("");
							}}
						>
							<X />
						</button>
						{editor ||
							(modal === "Search" ? (
								<>
									<input
										ref={(node) => {
											if (node && document.activeElement !== node) node.focus();
										}}
										placeholder="Find pages or resources"
										value={q}
										onChange={(e) => search(e.target.value)}
									/>
									{[...routes, ...subjects, ...s.items.map((x) => x.id)]
										.filter((x) => x.toLowerCase().includes(q.toLowerCase()))
										.slice(0, 30)
										.map((a) => {
											const x = s.items.find((v) => v.id === a);
											return (
												<button
													type="button"
													className="event"
													key={a}
													onClick={() => {
														show("");
														search("");
														if (x) show(a);
														else go(a);
													}}
												>
													{x ? x.subject + " · " + x.title + " · " + x.kind : a}
												</button>
											);
										})}
								</>
							) : modal === "Notifications" ? (
								<>
									{title("Notifications")}
									{!s.history.length && empty("No alerts yet.")}
									{inbox}
								</>
							) : modal === "Add resource" ? (
								addForm("Resource")
							) : v ? (
								<>
									{title(v.title)}
									{!v.path.length && !v.url && (
										<button
											type="button"
											onClick={() => {
												if (
													confirm(
														"Remove this manually added resource and its linked plan entries?",
													)
												) {
													void change((x) => {
														x.items = x.items.filter((i) => i.id !== v.id);
														x.undo = x.undo.filter((i) => i.id !== v.id);
														x.tasks = x.tasks.filter((a) => a.item !== v.id);
														for (const i of x.items)
															if (i.link === v.id) i.link = "";
													});
													show("");
													pick([]);
												}
											}}
										>
											Remove resource
										</button>
									)}
									<p>
										{v.subject} · {v.chapter}
									</p>
									{v.kind === "video" ? (
										<>
											<p>
												{duration(v.study)} measured · {duration(v.replayed)}{" "}
												replayed · {v.sessions} sessions · {v.speed}×
											</p>
											<label>
												Correct progress (%)
												<input
													type="number"
													min="0"
													max="100"
													defaultValue={Math.round(progress(v))}
													onBlur={(e) => {
														const n = Number(e.target.value);
														if (n >= 0 && n <= 100)
															void patch(v, (x) => correct(x, n));
													}}
												/>
											</label>
											<button
												type="button"
												onClick={() =>
													patch(v, (x) => {
														x.skipped = !x.skipped;
													})
												}
											>
												{v.skipped ? "Unskip" : "Skip intentionally"}
											</button>
											<p>
												{notes
													.filter((a) => a.link === v.id)
													.map((a) => a.title + " · " + a.read)
													.join(", ") || "No linked notes"}
											</p>
										</>
									) : (
										<label>
											Linked lecture
											<select
												value={v.link}
												onChange={(e) => {
													const value = e.currentTarget.value;
													void patch(v, (x) => {
														x.link = value;
													});
												}}
											>
												<option value="">None</option>
												{videos
													.filter((x) => x.subject === v.subject)
													.map((x) => (
														<option key={x.id} value={x.id}>
															{x.title}
														</option>
													))}
											</select>
										</label>
									)}
									<label>
										Personal notes
										<textarea
											defaultValue={v.annotation}
											onBlur={(e) => {
												const a = e.target.value;
												void patch(v, (x) => {
													x.annotation = a;
												});
											}}
										/>
									</label>
									{(["priority", "difficulty", "confidence"] as const).map(
										(k) => (
											<label key={k}>
												{k}
												<input
													type="range"
													min="1"
													max="5"
													defaultValue={v[k]}
													onChange={(e) => {
														const a = Number(e.target.value);
														void patch(v, (x) => {
															x[k] = a;
														});
													}}
												/>
											</label>
										),
									)}
									<label>
										Review date
										<input
											type="date"
											value={v.review}
											onChange={(e) => {
												const value = e.currentTarget.value;
												void patch(v, (x) => {
													x.review = value;
												});
											}}
										/>
									</label>
									<p>{v.revisions.map((a) => date(a)).join(" · ")}</p>
									<button
										type="button"
										onClick={() =>
											patch(v, (x) => {
												x.review =
													p.spaced && p.intervals[x.revisions.length]
														? add(t, p.intervals[x.revisions.length])
														: "";
												x.revisions.push(Date.now());
												say("Review saved");
											})
										}
									>
										Record revision
									</button>
								</>
							) : null)}
					</section>
				</div>
			)}
			{toast && <aside>{toast}</aside>}
		</div>
	);
}
createRoot(document.getElementById("root")!).render(<App />);

function ReminderAccess() {
	const [enabled, setEnabled] = useState(false);
	const [error, setError] = useState("");
	const origins = ["https://*/*"];
	useEffect(() => {
		void chrome.scripting
			.getRegisteredContentScripts({ ids: ["meridianAlerts"] })
			.then((list) => setEnabled(!!list.length));
	}, []);
	async function toggleAccess() {
		setError("");
		try {
			if (enabled) {
				await chrome.scripting.unregisterContentScripts({
					ids: ["meridianAlerts"],
				});
				await chrome.permissions.remove({ origins });
				setEnabled(false);
			} else if (await chrome.permissions.request({ origins })) {
				await chrome.scripting.registerContentScripts([
					{
						id: "meridianAlerts",
						matches: origins,
						excludeMatches: [
							"https://nexttoppers.com/*",
							"https://www.nexttoppers.com/*",
						],
						js: ["reminder.js"],
					},
				]);
				setEnabled(true);
			}
		} catch {
			setError(
				"Could not change website access. Check Chrome extension permissions.",
			);
		}
	}
	return (
		<details>
			<summary>Floating reminders on other websites</summary>
			<p>
				Meridian and Next Toppers are included. Optionally allow the reminder
				card on other HTTPS websites. Reload open pages after changing this.
			</p>
			<button type="button" onClick={toggleAccess}>
				{enabled ? "Disable other websites" : "Allow other websites"}
			</button>
			{error && <p>{error}</p>}
		</details>
	);
}
