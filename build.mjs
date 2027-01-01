import { gzipSync, gunzipSync } from "node:zlib";
import { build } from "esbuild";
import fs from "node:fs";
import sharp from "sharp";
import { zipSync } from "fflate";
fs.mkdirSync("dist", { recursive: true });
const icons = {};
for (const size of [16, 32, 48, 128]) {
	icons[size] = size + ".png";
	await sharp("logo.svg")
		.resize(size)
		.png()
		.toFile("dist/" + icons[size]);
}
const matches = ["https://nexttoppers.com/*", "https://www.nexttoppers.com/*"];
fs.writeFileSync(
	"dist/manifest.json",
	JSON.stringify({
		manifest_version: 3,
		name: "Meridian • Next Toppers",
		version: "1.6.1",
		icons,
		permissions: [
			"alarms",
			"notifications",
			"offscreen",
			"storage",
			"scripting",
		],
		optional_host_permissions: ["https://*/*"],
		host_permissions: [...matches, "https://dylnd2lqy6eys.cloudfront.net/*"],
		action: { default_popup: "popup.html" },
		background: { service_worker: "worker.js" },
		content_scripts: [{ matches, js: ["content.js", "reminder.js"] }],
		content_security_policy: {
			extension_pages:
				"script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
		},
	}),
);
for (const name of ["dashboard", "popup", "ocr"])
	fs.writeFileSync(
		"dist/" + name + ".html",
		'<!doctype html><html lang="en"><meta charset=utf-8><title>Meridian</title><link rel="stylesheet" href="style.css"><body><div id="root"></div><script src="' +
			(name === "ocr" ? "ocr" : "ui") +
			'.js"></script>' +
			(name === "dashboard" ? '<script src="reminder.js"></script>' : "") +
			"</body></html>",
	);
await build({
	entryPoints: [
		"src/ui.tsx",
		"src/worker.ts",
		"src/content.ts",
		"src/ocr.ts",
		"src/reminder.ts",
	],
	bundle: true,
	minify: true,
	jsx: "automatic",
	outdir: "dist",
	target: "chrome120",
	legalComments: "eof",
});
for (const path of [
	"logo.svg",
	"style.css",
	"node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
	"node_modules/tesseract.js/dist/worker.min.js",
	"node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
	...["eng", "hin"].map(
		(l) =>
			"node_modules/@tesseract.js-data/" +
			l +
			"/4.0.0_best_int/" +
			l +
			".traineddata.gz",
	),
])
	fs.copyFileSync(path, "dist/" + path.split("/").pop());
// Comment out legacy Hindi config entries without changing traineddata offsets.
const hindiPath = "dist/hin.traineddata.gz";
const hindi = gunzipSync(fs.readFileSync(hindiPath));
for (const line of [
	"classify_misfit_junk_penalty 0.125",
	"merge_fragments_in_matrix F",
]) {
	const offset = hindi.indexOf(line + "\n");
	if (offset >= 0) hindi[offset] = 35;
}
fs.writeFileSync(hindiPath, gzipSync(hindi));
fs.copyFileSync(
	"node_modules/@fontsource-variable/inter/LICENSE",
	"dist/Inter-LICENSE.txt",
);
fs.writeFileSync(
	"Meridian.zip",
	zipSync(
		Object.fromEntries(
			fs.readdirSync("dist").map((f) => [f, fs.readFileSync("dist/" + f)]),
		),
	),
);
