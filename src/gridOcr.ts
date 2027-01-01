import { PSM, type Worker } from "tesseract.js";
// Locate ruled tables by long horizontal edges, then find the vertical separators.
export async function ruled(
	img: ImageBitmap,
	worker: Worker,
	planner: boolean,
) {
	const canvas = document.createElement("canvas"),
		ctx = canvas.getContext("2d", { willReadFrequently: true })!;
	const w = Math.min(1500, img.width),
		h = Math.round((img.height * w) / img.width);
	canvas.width = w;
	canvas.height = h;
	ctx.drawImage(img, 0, 0, w, h);
	const rgba = ctx.getImageData(0, 0, w, h).data;
	const grey = new Uint8Array(w * h);
	for (let i = 0; i < grey.length; i++)
		grey[i] = (rgba[4 * i] + 2 * rgba[4 * i + 1] + rgba[4 * i + 2]) / 4;
	const gap = Math.max(2, Math.round(w / 320));
	function edges(
		n: number,
		m: number,
		at: (i: number, j: number) => number,
		ratio: number,
	) {
		const hits: number[] = [];
		let best = 0,
			last = -100;
		for (let i = gap; i < n - gap; i++) {
			let count = 0;
			for (let j = 0; j < m; j++) {
				const v = at(i, j);
				if (Math.abs(v - (at(i - gap, j) + at(i + gap, j)) / 2) > 22) count++;
			}
			if (count < m * ratio) continue;
			if (i - last > gap * 2) {
				hits.push(i);
				best = count;
			} else if (count > best) {
				hits[hits.length - 1] = i;
				best = count;
			}
			last = i;
		}
		return hits;
	}
	const lines = edges(h, w, (y, x) => grey[y * w + x], 0.53);
	const candidates: { xs: number[]; ys: number[]; spread: number }[] = [];
	for (let i = 0; i + 8 < lines.length; i++) {
		const ys = lines.slice(i, i + 9);
		const dy = ys.slice(1).map((y, j) => y - ys[j]);
		if (Math.max(...dy) > Math.min(...dy) * 3) continue;
		const xs = edges(
			w,
			ys[8] - ys[1],
			(x, y) => grey[(ys[1] + y) * w + x],
			0.64,
		);
		if (xs.length === 4) {
			const spread = Math.max(...dy) / Math.min(...dy);
			const prev = candidates.at(-1);
			if (!prev || ys[0] >= prev.ys[8]) candidates.push({ xs, ys, spread });
			else if (prev.spread > spread)
				candidates[candidates.length - 1] = { xs, ys, spread };
		}
	}
	const table = planner ? candidates.at(-1) : candidates[0];
	if (!table) return;
	const { xs, ys } = table;
	const sheet = document.createElement("canvas"),
		c = sheet.getContext("2d", { willReadFrequently: true })!;
	const scale = Math.min(9, Math.max(1, Math.ceil(135 / (ys[2] - ys[1]))));
	const result: string[][] = [];
	for (let r = 0; r < 8; r++) {
		result.push([]);
		for (let col = 0; col < 3; col++) {
			const x = xs[col] + gap + 1,
				y = ys[r] + gap + 1;
			const width = xs[col + 1] - xs[col] - 2 * (gap + 1),
				height = ys[r + 1] - ys[r] - 2 * (gap + 1);
			if (width <= 0 || height <= 0) return;
			sheet.width = width * scale + 80;
			sheet.height = height * scale + 60;
			c.fillStyle = "white";
			c.fillRect(0, 0, sheet.width, sheet.height);
			c.imageSmoothingQuality = "high";
			c.drawImage(
				canvas,
				x,
				y,
				width,
				height,
				40,
				30,
				width * scale,
				height * scale,
			);
			const image = c.getImageData(40, 30, width * scale, height * scale),
				p = image.data;
			let avg = 0;
			for (let i = 0; i < p.length; i += 4) avg += p[i + 1];
			avg /= p.length / 4;
			for (let i = 0; i < p.length; i += 4) {
				const value = (p[i] + 2 * p[i + 1] + p[i + 2]) / 4;
				p[i] =
					p[i + 1] =
					p[i + 2] =
						avg < 130
							? r === 0
								? p[i + 1] > 116
									? 0
									: 255
								: 255 - (value - avg - 4) * 1.6
							: value;
			}
			c.putImageData(image, 40, 30);

			await worker.setParameters({
				tessedit_pageseg_mode:
					r === 0
						? PSM.SPARSE_TEXT
						: col === 1
							? PSM.SINGLE_BLOCK
							: PSM.SINGLE_LINE,
			});
			let {
				data: { text },
			} = await worker.recognize(sheet.toDataURL());
			if (!r && col && !/\d[:.]\d{2}\s*[AP]M/i.test(text)) {
				const strip = document.createElement("canvas");
				let left = image.width,
					right = 0,
					top = image.height,
					bottom = 0;
				for (let y = 8; y < image.height - 8; y++)
					for (let x = 10; x < image.width - 10; x++) {
						if (p[(y * image.width + x) * 4] > 90) continue;
						left = Math.min(left, x);
						right = Math.max(right, x);
						top = Math.min(top, y);
						bottom = Math.max(bottom, y);
					}
				if (right > left && bottom > top) {
					const h = bottom - top + 1,
						w = right - left + 1;
					// Thin bold display lettering before retrying the time header.
					const shrink = 2,
						scale = 1.1;
					strip.width = 40 + Math.round(((w * 48) / h) * scale);
					strip.height = 88;
					const sc = strip.getContext("2d")!;
					sc.fillStyle = "white";
					sc.fillRect(0, 0, strip.width, strip.height);
					sc.imageSmoothingQuality = "high";
					sc.drawImage(
						sheet,
						left + 40,
						top + 30,
						w,
						h,
						20,
						20,
						strip.width - 40,
						48,
					);
					const original = sc.getImageData(0, 0, strip.width, strip.height);
					const slim = sc.getImageData(0, 0, strip.width, strip.height);
					for (let y = 5; y < strip.height - 5; y++)
						for (let x = 5; x < strip.width - 5; x++) {
							const k = (y * strip.width + x) * 4;
							slim.data[k] =
								slim.data[k + 1] =
								slim.data[k + 2] =
									Math.max(
										original.data[k],
										original.data[k - 4 * shrink],
										original.data[k + 4 * shrink],
										original.data[k + 4 * strip.width * shrink],
										original.data[k - 4 * strip.width * shrink],
									);
						}
					sc.putImageData(slim, 0, 0);
					await worker.setParameters({
						tessedit_pageseg_mode: PSM.SINGLE_LINE,
					});
					text = (await worker.recognize(strip.toDataURL())).data.text;
				}
			}
			result[r].push(text.trim().replace(/\s+/g, " "));
		}
	}
	return result;
}
