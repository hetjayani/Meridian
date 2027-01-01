// A content script can outlive its extension after a reload or update.
export function connected() {
	try {
		return Boolean(chrome.runtime?.id);
	} catch {
		return false;
	}
}
export function messenger(disconnect: () => void) {
	return async (type: string, args = {}) => {
		if (connected()) {
			try {
				return await chrome.runtime.sendMessage({ type, ...args });
			} catch (err) {
				if (connected() && !/extension context invalidated/i.test(String(err)))
					throw err;
			}
		}
		disconnect();
		return undefined;
	};
}
