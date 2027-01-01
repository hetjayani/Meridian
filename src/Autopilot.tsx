import { useState } from "react";
import {
	type State,
	type Pilot,
	type Item,
	subjects,
	modes,
	clock,
	date,
	add,
	time12,
	markNote,
	correct,
	done,
	displayProgress,
} from "./model";
import { plan, initial, factors } from "./pilot";
import { change } from "./db";
const time = (n: number) => time12(clock(n));
export function Autopilot({
	s,
	open,
}: {
	s: State;
	open: (v: Item) => unknown;
}) {
	const [draft, setDraft] = useState<Pilot>();
	const [hidden, setHidden] = useState<string[]>([]);
	const now = Date.now();
	const saved = s.pilot;
	const active =
		saved?.start && saved.start + saved.minutes * 60000 > now
			? saved
			: undefined;
	const defaults = {
		...initial(),
		weights: saved?.weights ?? initial().weights,
		minutes: saved?.minutes ?? 60,
		skip: hidden,
	};
	const p = draft ?? active ?? defaults;
	const { rows, pool, minutes, next, busy, end } = plan(s, p, now);
	const exams = s.exams.filter((e) => e.date >= date(now));
	const live = !!active && !draft;
	const edit = (patch: Partial<Pilot>) =>
		setDraft({ ...p, order: [], skip: [], ...patch });
	const save = (value: Pilot) =>
		change((x) => {
			x.pilot = value;
		});
	const ordered = pool.map((x) => x.v.id);
	const update = (patch: Partial<Pilot>) => {
		if (draft) setDraft({ ...p, ...patch });
		else if (live) void save({ ...p, ...patch });
		else setHidden(patch.skip ?? []);
	};
	const skip = (id: string) => update({ skip: [...p.skip, id] });
	const start = () => {
		const stamp = Date.now();
		const duration = p.until
			? Math.min(1440, Math.ceil(((next?.start ?? stamp) - stamp) / 60000))
			: p.minutes;
		if (duration <= 0) return;
		void save({
			...p,
			start: stamp,
			minutes: duration,
			until: false,
			order: ordered,
		}).then(() => {
			setDraft(undefined);
			setHidden([]);
		});
	};
	type Pick = (typeof pool)[number];
	const finish = (item: Pick) =>
		change((x) => {
			const v = x.items.find((i) => i.id === item.v.id);
			if (!v) return;
			if (item.review) {
				const delay = x.prefs.intervals[v.revisions.length];
				v.review = x.prefs.spaced && delay ? add(date(), delay) : "";
				v.revisions.push(Date.now());
			} else if (!done(v)) {
				if (v.kind === "video") correct(v, 100);
				else markNote(v, "Read");
			}
		});
	const name = (item: Pick) =>
		(item.review ? "Revise · " : "") + item.v.subject + " · " + item.v.title;
	const featured = live ? rows[0]?.item : pool[0];
	const seen = new Set<string>();
	return (
		<section className="pilot">
			<div className="line">
				<h2>
					{draft
						? "Plan a session"
						: live
							? "Current session"
							: "Recommended for you"}
				</h2>
				{draft ? (
					<button type="button" onClick={() => setDraft(undefined)}>
						Cancel
					</button>
				) : live ? (
					<button
						type="button"
						onClick={() =>
							void save({
								...initial(),
								weights: p.weights,
								minutes: p.minutes,
							})
						}
					>
						End session
					</button>
				) : (
					<button
						type="button"
						className="primary"
						onClick={() =>
							setDraft({ ...defaults, skip: [], exam: exams[0]?.id ?? "" })
						}
					>
						Start Autopilot
					</button>
				)}
			</div>
			{draft && (
				<>
					<div className="row">
						{[30, 60, 120, 180].map((n) => (
							<button
								key={n}
								type="button"
								aria-pressed={!p.until && p.minutes === n}
								onClick={() => edit({ minutes: n, until: false })}
							>
								{n} min
							</button>
						))}
						<button
							type="button"
							disabled={!next || next.start - now > 86400000}
							aria-pressed={p.until}
							onClick={() => edit({ until: true })}
						>
							Until class
						</button>
						<label>
							Custom minutes
							<input
								type="number"
								min="1"
								max="1440"
								value={p.until ? minutes : p.minutes || ""}
								onChange={(e) =>
									edit({
										until: false,
										minutes: Math.max(
											0,
											Math.min(1440, Math.floor(+e.target.value)),
										),
									})
								}
							/>
						</label>
						<label>
							Study mode
							<select
								aria-label="Study mode"
								value={p.mode}
								onChange={(e) =>
									edit({ mode: e.target.value as Pilot["mode"] })
								}
							>
								{modes.map((m) => (
									<option key={m}>{m}</option>
								))}
							</select>
						</label>
						{p.mode === "Subject focus" && (
							<label>
								Subject
								<select
									aria-label="Subject"
									value={p.subject}
									onChange={(e) =>
										edit({ subject: e.target.value as Pilot["subject"] })
									}
								>
									{subjects.map((m) => (
										<option key={m}>{m}</option>
									))}
								</select>
							</label>
						)}
						{p.mode === "Exam preparation" &&
							(exams.length ? (
								<label>
									Exam
									<select
										value={p.exam}
										onChange={(e) => edit({ exam: e.target.value })}
									>
										{exams.map((m) => (
											<option key={m.id} value={m.id}>
												{m.title} · {m.date}
											</option>
										))}
									</select>
								</label>
							) : (
								<a href="#Exams">Add an upcoming exam</a>
							))}
					</div>
					<label className="switch">
						<input
							type="checkbox"
							checked={p.practice}
							onChange={(e) => edit({ practice: e.target.checked })}
						/>
						Include optional modules
					</label>
					<details>
						<summary>Priority weights</summary>
						<div className="row">
							{factors.map((f, i) => (
								<label key={f}>
									{f}
									<input
										type="number"
										min="0"
										max="100"
										value={p.weights[i]}
										onChange={(e) =>
											edit({
												weights: p.weights.map((w, j) =>
													j === i
														? Math.max(0, Math.min(100, +e.target.value))
														: w,
												),
											})
										}
									/>
								</label>
							))}
						</div>
						<button
							type="button"
							onClick={() => edit({ weights: initial().weights })}
						>
							Reset weights
						</button>
					</details>
				</>
			)}
			{(draft || live) && (
				<p>
					{p.mode} · {minutes} min available{" "}
					{minutes > 0 && "until " + time(end)}
					{busy &&
						busy.start <= end &&
						" · " + busy.label + " at " + time(busy.start)}
				</p>
			)}
			{!minutes ? (
				<p>
					{busy && busy.start <= now
						? "Scheduled time for " +
							busy.label +
							". Planning resumes afterwards."
						: "Choose a free study window."}
				</p>
			) : !pool.length ? (
				<p>
					{draft || live
						? "No matching work. Try another mode or end the session."
						: "No suggestions right now. Sync your course or check back later."}
				</p>
			) : (
				!draft &&
				(featured ? (
					<>
						<small>
							{featured.v.chapter} · {featured.score}/100 priority
						</small>
						<h3>{name(featured)}</h3>
						<p>
							{featured.reason} ·{" "}
							{featured.unknown ? "Duration unknown, plan " : "About "}
							{featured.minutes} min
							{featured.v.kind === "video" &&
								!featured.review &&
								" · " + displayProgress(featured.v) + "%"}
						</p>
						<div className="row">
							<button
								type="button"
								className="primary"
								onClick={() => open(featured.v)}
							>
								{featured.v.kind === "video" ? "Open lecture" : "Open material"}
							</button>
							{live && (
								<button type="button" onClick={() => void finish(featured)}>
									{featured.review ? "Record revision" : "Mark complete"}
								</button>
							)}
							<button type="button" onClick={() => skip(featured.v.id)}>
								Skip
							</button>
						</div>
						{!live &&
							pool.slice(1, 3).map((i) => (
								<button
									className="plain"
									type="button"
									key={i.v.id}
									onClick={() => open(i.v)}
								>
									Next · {name(i)} · {i.minutes} min
								</button>
							))}
					</>
				) : (
					<h3>Break until {time(rows[0].end)}</h3>
				))
			)}
			{p.skip.length > 0 && (
				<button type="button" onClick={() => update({ skip: [] })}>
					Restore skipped
				</button>
			)}
			{(live || draft) && rows.length > 0 && (
				<details open={!!draft}>
					<summary>
						Session plan · {Math.round((rows.at(-1)!.end - now) / 60000)} min
					</summary>
					{rows.map(({ start, end, item }) => {
						const id = item?.v.id;
						const index = id ? ordered.indexOf(id) : -1;
						const controls = draft && id && !seen.has(id);
						if (id) seen.add(id);
						const move = (j: number) => {
							const order = ordered.slice();
							[order[index], order[j]] = [order[j], order[index]];
							update({ order });
						};
						return (
							<div className="row" key={start - now}>
								<small>
									{time(start)} – {time(end)}
								</small>
								<div className="grow">
									{item ? name(item) : "Break"}
									{item && (
										<small>
											{item.unknown ? "Estimated block" : item.reason}
											{item.minutes > (end - start) / 60000
												? " · Partial block"
												: ""}
										</small>
									)}
								</div>
								{controls && (
									<>
										<button
											type="button"
											disabled={!index}
											onClick={() => move(index - 1)}
										>
											Up
										</button>
										<button
											type="button"
											disabled={index === ordered.length - 1}
											onClick={() => move(index + 1)}
										>
											Down
										</button>
										<select
											aria-label="Replace task"
											value=""
											onChange={(e) => move(+e.target.value)}
										>
											<option value="" disabled>
												Swap with…
											</option>
											{pool.map(
												(other, j) =>
													j !== index && (
														<option key={other.v.id} value={j}>
															{name(other)}
														</option>
													),
											)}
										</select>
										<button type="button" onClick={() => skip(id)}>
											Remove
										</button>
									</>
								)}
							</div>
						);
					})}
				</details>
			)}
			{draft && (
				<button
					type="button"
					className="primary"
					disabled={!rows.length}
					onClick={start}
				>
					Start session
				</button>
			)}
			{live && (
				<div className="track">
					<div
						style={{
							width:
								Math.min(100, (100 * (now - p.start)) / (p.minutes * 60000)) +
								"%",
							background: "var(--accent)",
						}}
					/>
				</div>
			)}
		</section>
	);
}
