import { connected, messenger } from "./runtime";
import type { Notice } from "./model";
const host = document.createElement("div");
host.id = "meridian-alert";
const root = host.attachShadow({ mode: "open" });
root.innerHTML = `<style>
:host{all:initial;position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;color:#fafaff;font:14px/1.45 system-ui}
article{background:#181726;border:1px solid #857bca;padding:18px 22px;border-radius:22px;width:min(350px,78vw);box-shadow:0 10px 40px #08062155;text-align:center}
b{font-size:20px;display:block}small{color:#c3baff;font-weight:bold;letter-spacing:2px}p{margin:6px 0 14px;overflow-wrap:anywhere}
button{background:#33324a;color:white;padding:9px 12px;border:none;border-radius:20px;font:600 13px system-ui;margin:3px;cursor:pointer}button:first-child{color:#19152a;background:#c8bcff}button:hover{filter:brightness(1.2)}
article.live{border:2px solid #ff807e}article.live small{color:#ff9898}
article.mini{width:auto;padding:3px 10px;border-radius:36px}.mini p,.mini small,.mini div{display:none}.mini b{font-size:14px;display:inline}header{cursor:pointer}
</style><article role="region" aria-label="Meridian reminder"><header tabindex="0" role="button"><small>MERIDIAN</small><b></b></header><p></p><div><button>Join class</button><button>Snooze 5m</button><button>Dismiss</button></div></article>`;
const box = root.querySelector("article")!,
	header = root.querySelector("header")!,
	buttons = root.querySelectorAll("button");
let current: Notice | undefined, timer: number;
function paint(n?: Notice) {
	if (current?.id === n?.id) return;
	current = n;
	clearInterval(timer);
	if (!n) {
		host.remove();
		return;
	}
	root.querySelector("p")!.textContent = n.message;
	buttons[0].textContent = n.lesson ? "Join class" : "Open";
	buttons[1].hidden = !n.lesson;
	let phase = "";
	function tick() {
		if (!connected()) return paint();
		if (!n) return;
		const seconds = Math.ceil(((n.start || 0) - Date.now()) / 1000);
		const next = !n.start
			? "card"
			: seconds > 300
				? "mini"
				: seconds > 0
					? "card"
					: "live";
		if (phase !== next) {
			box.className = phase = next;
		}
		const title = n.start
			? n.title.split(" starts")[0].split(" started")[0] +
				(seconds > 0
					? " · " +
						Math.floor(seconds / 60) +
						":" +
						String(seconds % 60).padStart(2, "0")
					: " · LIVE")
			: n.title;
		root.querySelector("b")!.textContent = title;
	}
	tick();
	if (n.start) timer = window.setInterval(tick, 1000);
	document.documentElement.append(host);
}
header.title = "Expand or minimise";
header.onclick = () => box.classList.toggle("mini");
header.onkeydown = (e) => {
	if (e.key === "Enter" || e.key === " ") {
		e.preventDefault();
		header.click();
	}
};
const send = messenger(() => paint());
buttons.forEach((b, i) => {
	b.onclick = () => {
		if (current)
			void send("answer", {
				id: current.id,
				action: ["open", "later", "dismiss"][i],
			});
	};
});
async function refresh() {
	if (!connected()) {
		paint();
		return;
	}
	try {
		paint(await send("currentAlert"));
	} catch {
		paint();
	}
}
chrome.runtime.onMessage.addListener((m) => {
	if (m.type === "alertsChanged") void refresh();
});
document.addEventListener("visibilitychange", () => {
	if (!document.hidden) void refresh();
});
void refresh();
