import { chapterNo, chapterSort } from "./chapters";
import { category, categories, core, groupName } from "./model";
import type { Item, Subject } from "./model";
import { subjects, done, remaining } from "./model";
import {
	ArrowLeft,
	ChevronRight,
	PlaySquare,
	Notebook,
	BookOpen,
	Layers,
	FileText,
} from "lucide-react";
import type { ReactNode } from "react";
export function locationParts() {
	const parts = location.hash
		.slice(1)
		.split("/")
		.map((x) => decodeURIComponent(x));
	return subjects.some((s) => s === parts[0])
		? ["My Subjects", ...parts]
		: parts;
}
export function Browse({
	page,
	path,
	items,
	art,
	color,
	leaf,
	tools,
}: {
	page: string;
	path: string[];
	items: Item[];
	art: (s: Subject) => ReactNode;
	color: (s: Subject) => string;
	leaf: ReactNode;
	tools: ReactNode;
}) {
	const [subject, chapter, kind] = path;
	const backlog = page === "Backlogs";
	const single =
		page === "Lecture Library" ||
		(page === "Notes" &&
			!items.some(
				(i) => i.subject === subject && i.chapter === chapter && !core(i),
			));
	const label = groupName;
	const labels = [page, subject, chapter, kind && label(kind)].filter(Boolean);
	const link = (parts: string[]) =>
		"#" + [page, ...parts].map(encodeURIComponent).join("/");
	const list = items.filter(
		(i) =>
			(!subject || i.subject === subject) &&
			(!chapter || i.chapter === chapter) &&
			(!kind || category(i) === kind),
	);
	const finished = backlog && list.length === 0;
	const end = !!chapter && (single || !!kind);
	const minutes = Math.ceil(list.reduce((n, i) => n + remaining(i), 0) / 60);
	const counts = (rows: Item[]) =>
		[
			rows.filter((v) => v.kind === "video").length,
			rows.filter((v) => category(v) === "note").length,
		]
			.map((n, i) =>
				(i === 0 && page === "Notes") || (i === 1 && page === "Lecture Library")
					? ""
					: n + " " + (i ? "note" : "video") + (n === 1 ? "" : "s"),
			)
			.filter(Boolean)
			.join(" · ");
	const tiles = !subject
		? [...subjects]
		: !chapter
			? [...new Set(list.map((v) => v.chapter))].sort((a, b) =>
					chapterSort(subject, a, b),
				)
			: backlog
				? ["video", "note"]
				: page === "Notes"
					? ["note", "module", "pager"]
					: [...categories];
	return (
		<div className="browse">
			{path.length > 0 && (
				<div className="crumbs">
					<a href={link(path.slice(0, -1))}>
						<ArrowLeft />
						Back
					</a>
					{labels.slice(0, -1).map((name, i) => (
						<a key={link(path.slice(0, i))} href={link(path.slice(0, i))}>
							{name}
							<ChevronRight />
						</a>
					))}
				</div>
			)}
			<div className="line">
				<div>
					<h1>{end && single ? chapter : labels.at(-1)}</h1>
					<small>
						{kind && !["video", "note"].includes(kind)
							? list.length + " resources"
							: counts(list)}
						{backlog ? " pending" : ""}
						{minutes
							? " · " +
								(minutes >= 60 ? Math.floor(minutes / 60) + "h " : "") +
								(minutes % 60) +
								"m of known video time"
							: ""}
					</small>
				</div>
				{tools}
			</div>
			{finished && (
				<section className="clearState">
					<h3>{subject ? "All caught up here" : "No pending work"}</h3>
					<p>Completed work stays in My Subjects.</p>
					{subject && <a href={link([])}>All backlogs</a>}
				</section>
			)}
			{!end && !finished && (
				<div
					className={
						"tiles " +
						(!subject
							? "subjectsGrid"
							: !chapter
								? "chapterGrid"
								: "resourceGrid")
					}
				>
					{tiles.map((key) => {
						const rows = list.filter((i) =>
							!subject
								? i.subject === key
								: !chapter
									? i.chapter === key
									: category(i) === key,
						);
						const tone = color((subject || key) as Subject);
						const counted = chapter ? rows : rows.filter(core);
						const complete = counted.filter(done).length;
						const caption =
							!subject || !chapter
								? counts(rows)
								: rows.length +
									" " +
									(key === "video"
										? "lecture"
										: key === "pager"
											? "one pager"
											: key === "module"
												? "resource"
												: "note") +
									(rows.length === 1 ? "" : "s");
						return (
							<a
								className="tile"
								key={key}
								href={rows.length ? link([...path, key]) : undefined}
								aria-disabled={!rows.length}
								style={{ "--tone": tone } as React.CSSProperties}
							>
								<div className="line">
									{!subject ? (
										art(key as Subject)
									) : chapter ? (
										key === "video" ? (
											<PlaySquare />
										) : key === "module" ? (
											<Layers />
										) : key === "pager" ? (
											<FileText />
										) : (
											<Notebook />
										)
									) : (
										<span>
											<BookOpen />{" "}
											{chapterNo(subject, key)
												? String(chapterNo(subject, key)).padStart(2, "0")
												: ""}
										</span>
									)}
									{rows.length > 0 && <ChevronRight />}
								</div>
								<h3>{chapter ? label(key) : key}</h3>
								<small>
									{rows.length
										? caption
										: backlog
											? "All clear"
											: "No resources yet"}
								</small>
								{!backlog && !!counted.length && (
									<>
										<div className="track">
											<div
												style={{
													background: tone,
													width: (100 * complete) / counted.length + "%",
												}}
											/>
										</div>
										<small>
											{complete} of {counted.length} complete
										</small>
									</>
								)}
							</a>
						);
					})}
				</div>
			)}
			{end && !finished && leaf}
		</div>
	);
}
