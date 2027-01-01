import Dexie, { type Table } from "dexie";
import { fresh, pending, restore, date, type State } from "./model";
export class Store extends Dexie {
	declare data: Table<State, string>;
	constructor(name = "meridian-local") {
		super(name);
		this.version(1).stores({ data: "" });
		this.version(2)
			.stores({ data: "" })
			.upgrade((tx) =>
				tx
					.table("data")
					.toCollection()
					.modify((value, ref) => {
						ref.value = restore(value);
					}),
			);
	}
	async read() {
		return (await this.data.get("course")) ?? fresh();
	}
	async change<T>(apply: (s: State) => T) {
		return this.transaction("rw", this.data, async () => {
			const s = await this.read();
			const result = apply(s);
			s.trend[date()] = s.items.filter(
				(i) => i.kind === "video" && pending(i),
			).length;
			await this.data.put(s, "course");
			return result;
		});
	}
}
export const db = new Store();
export const change = async <T>(apply: (s: State) => T) => {
	const result = await db.change(apply);
	void chrome.runtime.sendMessage({ type: "changed" }).catch(() => {});
	return result;
};
