import { useState } from "react";
import { CalendarDays, BookOpen, Upload, X } from "lucide-react";
import { type Lesson, type Subject, subjects, add, blankLesson } from "./model";
import { monday, pairGrid, weekOf } from "./week";
import { change } from "./db";
import { accept } from "./schedule";
type Photo = { name: string; data: string };
export function WeekImport({
	anchor,
	onSaved,
}: {
	anchor: string;
	onSaved: (day: string) => void;
}) {
	const [photos, setPhotos] = useState<(Photo | undefined)[]>([]);
	const [busy, setBusy] = useState(false),
		[status, message] = useState("");
	const [rows, setRows] = useState<Lesson[]>();
	const [week, setWeek] = useState(monday(anchor));
	function replace(i: number, photo?: Photo) {
		setPhotos((old) => {
			const next = old.slice();
			next[i] = photo;
			return next;
		});
		setRows(undefined);
		message("");
	}
	function upload(i: number, f?: File) {
		if (!f) return;
		if (f.size > 12000000 || !/^image\/(png|jpeg|webp)$/.test(f.type)) {
			message("Choose a PNG, JPEG or WebP under 12 MB.");
			return;
		}
		const reader = new FileReader();
		reader.onload = () =>
			replace(i, { name: f.name, data: String(reader.result) });
		reader.onerror = () => message("Could not open that image.");
		reader.readAsDataURL(f);
	}
	async function analyse() {
		setBusy(true);
		message("Reading both tables locally…");
		setRows(undefined);
		try {
			const result = await chrome.runtime.sendMessage({
				type: "weekImages",
				timetable: photos[0]?.data,
				planner: photos[1]?.data,
			});
			if (!Array.isArray(result) || !result[0]?.length || !result[1]?.length)
				throw Error();
			const [a, b] = result;
			const detected = weekOf(b, anchor);
			const start = detected ?? monday(anchor);
			const lessons = pairGrid(a, b, start);
			setWeek(start);
			setRows(lessons);
			message(
				lessons.length
					? (detected
							? "Verify the week and titles. "
							: "Dates unclear. Select the correct week. ") +
							"Check suggested chapter names and lecture numbers."
					: "No lectures recognised. Try a sharper image or add the missing classes.",
			);
		} catch {
			message(
				"Could not read both tables. Upload clear images with the headers and all rows visible.",
			);
		} finally {
			setBusy(false);
		}
	}
	function patch(id: string, values: Partial<Lesson>) {
		setRows((old) => old?.map((e) => (e.id === id ? { ...e, ...values } : e)));
	}
	async function save() {
		if (!rows?.length) return;
		if (
			rows.some((r) => !r.start || !r.date) ||
			new Set(rows.map((r) => r.date + r.start)).size !== rows.length
		) {
			message("Check missing dates, times and duplicate time slots.");
			return;
		}
		setBusy(true);
		try {
			const changes = await change((s) => {
				const changes = accept(s, rows);
				s.sync.timetable = changes.length + " upcoming lecture changes saved";
				return changes;
			});
			void chrome.runtime.sendMessage({ type: "confirmed", changes });
			onSaved(week);
			setRows(undefined);
			setPhotos([]);
			message(
				changes.length +
					" changes saved. Past and unchanged lectures were left as they were.",
			);
		} catch {
			message("Could not save. Please retry.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="weekImport">
			<div className="line">
				<h2>Import your week</h2>
				<small>Local image analysis · IST</small>
			</div>
			<div className="two">
				{["Timetable", "Weekly planner"].map((title, i) => {
					const Icon = i ? BookOpen : CalendarDays,
						photo = photos[i];
					return (
						<label key={title} className="photoSlot">
							{photo ? <img src={photo.data} alt="" /> : <Icon />}
							<span>
								<strong>{title}</strong>
								<small>
									{photo?.name ||
										(i
											? "Dates and chapter names"
											: "Weekdays, subjects and class times")}
								</small>
							</span>
							<Upload />
							<input
								type="file"
								aria-label={title + " image"}
								disabled={busy}
								accept="image/png,image/jpeg,image/webp"
								onChange={(e) => {
									upload(i, e.target.files?.[0]);
									e.target.value = "";
								}}
							/>
						</label>
					);
				})}
			</div>
			<div className="row">
				<button
					type="button"
					className="primary"
					disabled={busy || !photos[0] || !photos[1]}
					onClick={analyse}
				>
					{busy ? "Working…" : "Analyse & sync"}
				</button>
				{photos[0] && !photos[1] && (
					<button
						type="button"
						disabled={busy}
						onClick={() => replace(1, photos[0])}
					>
						Both tables are in this image
					</button>
				)}
				{photos.some(Boolean) && (
					<button
						type="button"
						disabled={busy}
						onClick={() => {
							setPhotos([]);
							setRows(undefined);
							message("");
						}}
					>
						Clear images
					</button>
				)}
			</div>
			<small role="status">{status}</small>
			{rows && (
				<>
					<div className="line">
						<h3>{rows.length} lectures to review</h3>
						<label>
							Week starting
							<input
								type="date"
								value={week}
								onChange={(e) => {
									if (!e.target.value) return;
									const next = monday(e.target.value);
									const offset =
										(Date.parse(next) - Date.parse(week)) / 86400000;
									setWeek(next);
									setRows(
										rows.map((r) => ({
											...r,
											date: r.date ? add(r.date, offset) : next,
										})),
									);
								}}
							/>
						</label>
					</div>
					{rows.map((e) => (
						<div key={e.id} className="reviewSlot">
							<input
								aria-label="Lecture date"
								type="date"
								value={e.date}
								onChange={(a) => patch(e.id, { date: a.target.value })}
							/>
							<input
								aria-label="Start time"
								type="time"
								value={e.start}
								onChange={(a) => patch(e.id, { start: a.target.value })}
							/>
							<select
								aria-label="Subject"
								value={e.subject}
								onChange={(a) =>
									patch(e.id, { subject: a.target.value as Subject })
								}
							>
								{subjects.map((x) => (
									<option key={x}>{x}</option>
								))}
							</select>
							<input
								aria-label="Chapter"
								placeholder="Verify chapter"
								className={e.title ? "" : "missingChapter"}
								value={e.title}
								onChange={(a) => patch(e.id, { title: a.target.value })}
							/>
							<button
								type="button"
								aria-label="Remove lecture"
								onClick={() => setRows(rows.filter((r) => r.id !== e.id))}
							>
								<X />
							</button>
						</div>
					))}
					<div className="row">
						<button
							type="button"
							onClick={() => setRows([...rows, blankLesson("Physics", week)])}
						>
							Add missing lecture
						</button>
						<button
							type="button"
							className="primary"
							disabled={busy || !rows.length}
							onClick={save}
						>
							Save upcoming lectures
						</button>
					</div>
				</>
			)}
		</section>
	);
}
