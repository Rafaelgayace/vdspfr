(() => {
	"use strict";

	const { metro, patcher, plugin, storage: vdStorage, ui } = vendetta;
	const { findByProps } = metro;
	const { React, ReactNative } = metro.common;
	const { before } = patcher;
	const { useProxy } = vdStorage;
	const { showToast } = ui.toasts;
	const { Forms } = ui.components;
	const { storage } = plugin;

	const TAG = "[Platform-Spoofer]";
	const IDENTIFY = 2;
	const CLOSING = 2; // WebSocket.CLOSING

	const PLATFORMS = Object.freeze({
		windows: { label: "Windows", description: "Discord Desktop", browser: "Discord Client" },
		web: { label: "Web", description: "Discord Web", browser: "Discord Web" },
		android: { label: "Android", description: "Discord Mobile", browser: "Discord Android" },
		ios: { label: "iOS", description: "Discord Mobile", browser: "Discord iOS" },
		xbox: { label: "Xbox", description: "Discord Console", browser: "Discord Embedded" },
		playstation: { label: "PlayStation", description: "Discord Console", browser: "Discord Embedded" },
		vr: { label: "VR", description: "Discord VR", browser: "Discord VR" },
	});

	const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
	const toast = message => {
		try {
			showToast(message);
		} catch {}
	};

	let Gateway = null;
	let unpatch = null;

	const currentPlatform = () => (has(PLATFORMS, storage.platform) ? storage.platform : "windows");

	const reconnect = () => {
		const current = Gateway?.getSocket?.();
		if (!current) return false;

		current.sessionId = null;
		current.seq = 0;

		const ws = current.webSocket;
		if (ws && ws.readyState < CLOSING) {
			ws.close(1000);
			return true;
		}

		return false;
	};

	const setPlatform = value => {
		value = String(value).toLowerCase();
		if (value === "desktop") value = "windows";
		if (!has(PLATFORMS, value)) return false;
		if (storage.platform === value) return true;

		storage.platform = value;

		const ok = reconnect();
		console.log(`${TAG} Platform changed to ${PLATFORMS[value].label} (reconnect: ${ok}).`);
		toast(ok ? `Platform: ${PLATFORMS[value].label}` : `Platform: ${PLATFORMS[value].label} (reconnect failed, restart the app)`);
		return true;
	};

	const patchIdentify = args => {
		const [op, data, ...rest] = args;
		if (op !== IDENTIFY || !data?.properties) return;

		const browser = PLATFORMS[currentPlatform()].browser;
		if (data.properties.browser === browser) return;

		return [op, { ...data, properties: { ...data.properties, browser } }, ...rest];
	};

	const Settings = () => {
		useProxy(storage);

		const { ScrollView } = ReactNative;
		const h = React.createElement;
		const selectedId = currentPlatform();
		const Radio = Forms.FormRadioRow;

		const rows = Object.entries(PLATFORMS).map(([id, value]) =>
			Radio
				? h(Radio, {
						key: id,
						label: value.label,
						subLabel: value.description,
						selected: id === selectedId,
						onPress: () => setPlatform(id),
				  })
				: h(Forms.FormRow, {
						key: id,
						label: (id === selectedId ? "✓ " : "") + value.label,
						subLabel: value.description,
						onPress: () => setPlatform(id),
				  })
		);

		return h(
			ScrollView,
			null,
			h(Forms.FormSection, { title: "Platform Spoofer - by _Dr1zzyx_" },
				h(Forms.FormText, null, 'Keep your account status set to "online"; you won\'t see the change yourself, but other users will see it.')
			),
			h(Forms.FormSection, { title: "Platform" }, rows),
			h(Forms.FormSection, { title: "Actions" },
				h(Forms.FormRow, {
					label: "Reconnect gateway",
					subLabel: "Forces a new IDENTIFY with the selected platform.",
					onPress: () => toast(reconnect() ? "Reconnecting..." : "Reconnect failed, restart the app"),
				})
			)
		);
	};

	return {
		onLoad() {
			storage.platform = currentPlatform();

			Gateway = findByProps("getSocket");
			if (!Gateway || typeof Gateway.getSocket !== "function") throw new Error(`${TAG} Gateway module not found.`);

			const socket = Gateway.getSocket();
			if (!socket) throw new Error(`${TAG} Gateway socket not found (not connected yet?).`);

			const target = has(socket, "send") ? socket : Object.getPrototypeOf(socket);
			if (!target || typeof target.send !== "function") throw new Error(`${TAG} Gateway socket has no send().`);

			unpatch = before("send", target, patchIdentify);
			console.log(`${TAG} Loaded.`);
		},

		onUnload() {
			unpatch?.();
			unpatch = null;

			try {
				reconnect();
			} catch {}

			Gateway = null;
			console.log(`${TAG} Unloaded.`);
		},

		settings: Settings,
	};
})()
