window.__ModuleLoader__.load({
	id: "dsh-subagent",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		// \0rolldown/runtime.js
		var __create = Object.create;
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __getProtoOf = Object.getPrototypeOf;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __copyProps = (to, from, except, desc) => {
			if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
			return to;
		};
		var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
			value: mod,
			enumerable: true
		}) : target, mod));
		let react = require("react");
		react = __toESM(react, 1);
		let react_jsx_runtime = require("react/jsx-runtime");
		// src/settings-protocol.ts
		const SETTINGS_ENDPOINT = "dsh-subagent";
		// src/client.tsx
		const labels = {
			en: {
				title: "Subagent profiles",
				builtin: "Built-in",
				description: "Description",
				prompt: "System prompt",
				model: "Provider / model",
				chooseModel: "Select a provider and model",
				noModels: "No models are available.",
				effort: "Reasoning effort",
				chooseEffort: "Select a reasoning effort",
				noEfforts: "This model exposes no selectable reasoning effort.",
				loading: "Loading…",
				retry: "Retry",
				required: "Choose a provider, model and reasoning effort to enable this profile.",
				local: "The local general-purpose.toml takes precedence. Select it under Local profiles to edit it.",
				localGroup: "Local profiles",
				noLocal: "No local profiles.",
				reload: "Reload file",
				createProfile: "Add subagent profile",
				profileName: "Profile name",
				provider: "Provider",
				localModel: "Model",
				whitelist: "Tool whitelist",
				blacklist: "Tool blacklist",
				enable: "Enable",
				addTool: "Add tool or pattern",
				removeTool: "Remove",
				nameHint: "Use lowercase letters, digits, hyphens or underscores. Start with a letter.",
				createHint: "The profile is created automatically when the required fields are complete.",
				emptyWhitelist: "An enabled empty whitelist allows only protected and child-local tools.",
				unavailableProviders: "Model lists unavailable",
				unavailable: "Unavailable"
			},
			zh: {
				title: "子代理 Profiles",
				builtin: "内置",
				description: "描述",
				prompt: "系统提示词",
				model: "供应商 / 模型",
				chooseModel: "选择供应商和模型",
				noModels: "没有可用的模型。",
				effort: "推理强度",
				chooseEffort: "选择推理强度",
				noEfforts: "此模型没有可选的推理强度。",
				loading: "加载中…",
				retry: "重试",
				required: "选择供应商、模型和推理强度后即可使用此 Profile。",
				local: "同名本地 general-purpose.toml 优先，可在「本地 Profiles」中选择并编辑。",
				localGroup: "本地 Profiles",
				noLocal: "没有本地 Profile。",
				reload: "重新读取文件",
				createProfile: "添加子代理 Profile",
				profileName: "Profile 名称",
				provider: "供应商",
				localModel: "模型",
				whitelist: "工具白名单",
				blacklist: "工具黑名单",
				enable: "启用",
				addTool: "添加工具或通配模式",
				removeTool: "移除",
				nameHint: "以小写字母开头，可使用小写字母、数字、连字符和下划线。",
				createHint: "填完必填字段后会自动创建 Profile。",
				emptyWhitelist: "启用空白名单时，只保留受保护工具和子代理自带的工具。",
				unavailableProviders: "无法加载模型列表的供应商",
				unavailable: "不可用"
			}
		};
		const surface = "var(--dsw-alias-bg-module-platform, #f5f6f7)";
		const border = "1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.12))";
		const styles = {
			page: {
				display: "flex",
				flexDirection: "column",
				gap: 12,
				maxWidth: 760,
				minWidth: 0,
				color: "var(--dsw-alias-label-primary)"
			},
			layout: {
				display: "flex",
				alignItems: "flex-start",
				flexWrap: "wrap",
				gap: 16,
				minWidth: 0
			},
			list: {
				flex: "0 0 190px",
				display: "grid",
				gap: 4
			},
			group: {
				padding: "6px 8px 2px",
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)"
			},
			row: {
				display: "grid",
				gap: 2,
				padding: "7px 9px",
				borderRadius: 8,
				minWidth: 0,
				textAlign: "left",
				background: "transparent",
				color: "inherit",
				font: "inherit",
				cursor: "pointer"
			},
			activeRow: { background: "var(--dsw-alias-interactive-bg-hover, rgba(38,49,72,.06))" },
			ellipsis: {
				whiteSpace: "nowrap",
				overflow: "hidden",
				textOverflow: "ellipsis",
				fontSize: 11
			},
			detail: {
				flex: "1 1 320px",
				minWidth: 0,
				display: "grid",
				gap: 12
			},
			field: {
				display: "grid",
				gap: 6,
				minWidth: 0,
				fontSize: 13
			},
			control: {
				width: "100%",
				boxSizing: "border-box",
				padding: "7px 10px",
				minHeight: 34,
				border: "1px solid transparent",
				borderRadius: 8,
				background: surface,
				color: "inherit",
				font: "inherit"
			},
			muted: {
				margin: 0,
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)"
			},
			error: {
				margin: 0,
				fontSize: 12,
				color: "var(--dsw-alias-state-error-primary, #c42323)"
			},
			button: {
				padding: "5px 12px",
				minHeight: 32,
				border,
				borderRadius: 8,
				background: "transparent",
				color: "inherit",
				font: "inherit"
			}
		};
		const validProfileName = /^[a-z][a-z0-9_-]{0,63}$/;
		function modelKey(route) {
			return JSON.stringify([route.provider, route.model]);
		}
		function message(error) {
			return error instanceof Error ? error.message : String(error);
		}
		function useAutoSave() {
			const pending = react.useRef(void 0);
			const running = react.useRef(void 0);
			const timer = react.useRef(void 0);
			const flush = react.useCallback(async function drain(all = true) {
				clearTimeout(timer.current);
				if (running.current) {
					await running.current;
					return drain(all);
				}
				const task = pending.current;
				if (!task) return;
				pending.current = void 0;
				running.current = task();
				try {
					await running.current;
				} finally {
					running.current = void 0;
				}
				if (all && pending.current) await drain();
			}, []);
			function schedule(task) {
				clearTimeout(timer.current);
				pending.current = task;
				if (task) timer.current = setTimeout(() => {
					flush(false);
				}, 500);
			}
			react.useEffect(() => () => {
				flush();
			}, [flush]);
			return {
				schedule,
				flush
			};
		}
		const inject = [
			"slots",
			"connection",
			"locale"
		];
		function apply(ctx) {
			const language = () => ctx.locale.getSnapshot().active.toLowerCase().startsWith("zh") ? "zh" : "en";
			const subscribe = (notify) => ctx.locale.subscribe(notify);
			async function rpc(method, payload, signal) {
				const response = await ctx.connection.rpc.call("/api", SETTINGS_ENDPOINT, {
					method,
					payload
				}, signal);
				if (!response.ok) throw new Error(response.error.message);
				return response.value;
			}
			function ProfileRow({ title, subtitle, active, disabled, select }) {
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					title: subtitle || title,
					"aria-pressed": active,
					disabled,
					onClick: select,
					style: {
						...styles.row,
						border: active ? border : "1px solid transparent",
						...active ? styles.activeRow : {}
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							...styles.ellipsis,
							fontSize: 13,
							fontWeight: 500
						},
						children: title
					}), subtitle && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							...styles.muted,
							...styles.ellipsis
						},
						children: subtitle
					})]
				});
			}
			function ToolListField({ label, values, change, l, disabled, emptyHint }) {
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
					style: {
						...styles.field,
						border: 0,
						margin: 0,
						padding: 0
					},
					disabled,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", {
							style: {
								padding: 0,
								marginBottom: 6,
								fontWeight: 500
							},
							children: label
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								"aria-label": l.enable + " " + label,
								checked: values !== void 0,
								onChange: (event) => change(event.target.checked ? [] : void 0)
							}),
							" ",
							l.enable
						] }),
						values?.map((entry, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 6
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								style: styles.control,
								required: true,
								"aria-label": label + " " + (index + 1),
								value: entry,
								onChange: (event) => {
									const next = [...values];
									next[index] = event.target.value;
									change(next);
								}
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: styles.button,
								"aria-label": l.removeTool + " " + label + " " + (index + 1),
								onClick: () => change(values.filter((_, item) => item !== index)),
								children: l.removeTool
							})]
						}, index)),
						values?.length === 0 && emptyHint && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: styles.muted,
							children: emptyHint
						}),
						values !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							style: {
								...styles.button,
								justifySelf: "start"
							},
							onClick: () => change([...values, ""]),
							children: l.addTool
						})
					]
				});
			}
			function LocalEditor({ name, models, l, drafts, saving, setSaving, onSaved, activeFlush }) {
				const cacheKey = name ?? "";
				const [draft, setDraft] = react.useState(() => drafts.get(cacheKey) ?? (name === null ? {
					name: "",
					fields: {
						provider: "",
						model: "",
						reasoning_effort: ""
					}
				} : void 0));
				const [load, reload] = react.useReducer((value) => value + 1, 0);
				const [error, setError] = react.useState("");
				const { schedule, flush } = useAutoSave();
				react.useEffect(() => {
					activeFlush.current = flush;
					return () => {
						if (activeFlush.current === flush) activeFlush.current = void 0;
					};
				}, [activeFlush, flush]);
				const [reading, setReading] = react.useState(false);
				const [efforts, setEfforts] = react.useState([]);
				const choiceId = react.useId();
				react.useEffect(() => {
					if (name === null || load === 0 && drafts.has(name)) return;
					const abort = new AbortController();
					setReading(true);
					rpc("readLocal", { name }, abort.signal).then((original) => {
						if (abort.signal.aborted) return;
						const next = {
							name,
							original,
							fields: original.fields
						};
						drafts.set(name, next);
						setDraft(next);
					}).catch((error) => {
						if (!abort.signal.aborted) setError(message(error));
					}).finally(() => {
						if (!abort.signal.aborted) setReading(false);
					});
					return () => abort.abort();
				}, [
					name,
					load,
					drafts
				]);
				const provider = draft?.fields.provider, model = draft?.fields.model;
				const listedModel = models.some((entry) => entry.provider === provider && entry.model === model);
				react.useEffect(() => {
					setEfforts([]);
					if (!listedModel || !provider || !model) return;
					const abort = new AbortController();
					rpc("efforts", {
						provider,
						model
					}, abort.signal).then((value) => {
						if (!abort.signal.aborted) setEfforts(value);
					}).catch(() => {});
					return () => abort.abort();
				}, [
					provider,
					model,
					listedModel
				]);
				function update(next) {
					drafts.set(cacheKey, next);
					setDraft(next);
					setError("");
					const { fields } = next;
					const valid = validProfileName.test(next.name) && [
						fields.provider,
						fields.model,
						fields.reasoning_effort
					].every((value) => value.trim()) && [fields.tool_whitelist, fields.tool_blacklist].every((list) => list?.every((value) => value.trim()) ?? true);
					schedule(valid ? () => save(next) : void 0);
				}
				async function save(snapshot) {
					const { name: profileName, fields } = snapshot;
					const original = drafts.get(cacheKey)?.original;
					if (original && JSON.stringify(fields) === JSON.stringify(original.fields)) return;
					const isNew = !original;
					if (isNew) setSaving(true);
					try {
						const document = original ? await rpc("saveLocal", {
							name: profileName,
							fields,
							revision: original.revision
						}) : await rpc("createLocal", {
							name: profileName,
							fields
						});
						const latest = drafts.get(cacheKey);
						const next = {
							name: profileName,
							original: document,
							fields: latest === snapshot ? document.fields : latest?.fields ?? document.fields
						};
						drafts.set(cacheKey, next);
						drafts.set(profileName, next);
						setDraft(next);
						setError("");
						onSaved(profileName, document, isNew);
					} catch (error) {
						setError(message(error));
					} finally {
						if (isNew) setSaving(false);
					}
				}
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: styles.detail,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							style: {
								margin: 0,
								fontSize: 14,
								overflowWrap: "anywhere"
							},
							children: name ?? l.createProfile
						}),
						error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "alert",
							style: styles.error,
							children: error
						}),
						!draft && !error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							style: styles.muted,
							children: l.loading
						}),
						name === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: styles.muted,
							children: l.createHint
						}),
						draft && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
							disabled: saving || reading,
							style: {
								...styles.detail,
								border: 0,
								padding: 0,
								margin: 0
							},
							children: [
								draft.original?.diagnostic && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									role: "status",
									style: styles.muted,
									children: draft.original.diagnostic
								}),
								name === null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.profileName, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										"aria-label": l.profileName,
										style: styles.control,
										required: true,
										pattern: "[a-z][a-z0-9_\\-]{0,63}",
										maxLength: 64,
										placeholder: "code-reviewer",
										value: draft.name,
										onChange: (event) => update({
											...draft,
											name: event.target.value
										})
									})]
								}),
								name === null && draft.name && !validProfileName.test(draft.name) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: styles.muted,
									children: l.nameHint
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.provider, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										"aria-label": l.provider,
										required: true,
										list: choiceId + "-providers",
										style: styles.control,
										value: draft.fields.provider,
										onChange: (event) => update({
											...draft,
											fields: {
												...draft.fields,
												provider: event.target.value,
												model: "",
												reasoning_effort: ""
											}
										})
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("datalist", {
									id: choiceId + "-providers",
									children: [...new Map(models.map((entry) => [entry.provider, entry.providerName]))].map(([id, title]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: id,
										label: title
									}, id))
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.localModel, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										"aria-label": l.localModel,
										required: true,
										list: choiceId + "-models",
										style: styles.control,
										value: draft.fields.model,
										onChange: (event) => update({
											...draft,
											fields: {
												...draft.fields,
												model: event.target.value,
												reasoning_effort: ""
											}
										})
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("datalist", {
									id: choiceId + "-models",
									children: models.filter((entry) => entry.provider === provider).map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: entry.model,
										label: entry.name
									}, entry.model))
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.effort, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										"aria-label": l.effort,
										required: true,
										list: choiceId + "-efforts",
										style: styles.control,
										value: draft.fields.reasoning_effort,
										onChange: (event) => update({
											...draft,
											fields: {
												...draft.fields,
												reasoning_effort: event.target.value
											}
										})
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("datalist", {
									id: choiceId + "-efforts",
									children: efforts.map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: entry.id,
										label: entry.name
									}, entry.id))
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.description, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										"aria-label": l.description,
										rows: 2,
										style: {
											...styles.control,
											resize: "vertical"
										},
										value: draft.fields.description ?? "",
										onChange: (event) => update({
											...draft,
											fields: {
												...draft.fields,
												description: event.target.value
											}
										})
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: styles.field,
									children: [l.prompt, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										"aria-label": l.prompt,
										rows: 9,
										style: {
											...styles.control,
											resize: "vertical"
										},
										value: draft.fields.developer_instruction ?? "",
										onChange: (event) => update({
											...draft,
											fields: {
												...draft.fields,
												developer_instruction: event.target.value
											}
										})
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToolListField, {
									l,
									label: l.whitelist,
									values: draft.fields.tool_whitelist,
									disabled: saving || reading,
									emptyHint: l.emptyWhitelist,
									change: (tool_whitelist) => update({
										...draft,
										fields: {
											...draft.fields,
											tool_whitelist
										}
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToolListField, {
									l,
									label: l.blacklist,
									values: draft.fields.tool_blacklist,
									disabled: saving || reading,
									change: (tool_blacklist) => update({
										...draft,
										fields: {
											...draft.fields,
											tool_blacklist
										}
									})
								})
							]
						}),
						name !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							style: {
								...styles.button,
								justifySelf: "start"
							},
							disabled: saving || reading,
							onClick: async () => {
								await flush();
								setError("");
								reload();
							},
							children: l.reload
						})
					]
				});
			}
			function Section() {
				const l = labels[react.useSyncExternalStore(subscribe, language)];
				const [data, setData] = react.useState();
				const [creating, setCreating] = react.useState(false);
				const activeFlush = react.useRef(void 0);
				const builtin = useAutoSave();
				const [activeLocal, setActiveLocal] = react.useState();
				const drafts = react.useRef(/* @__PURE__ */ new Map());
				const [key, setKey] = react.useState("");
				const [effort, setEffort] = react.useState("");
				const [efforts, setEfforts] = react.useState();
				const [effortError, setEffortError] = react.useState("");
				const [error, setError] = react.useState("");
				const [attempt, retry] = react.useReducer((value) => value + 1, 0);
				const [effortAttempt, retryEfforts] = react.useReducer((value) => value + 1, 0);
				react.useEffect(() => {
					const abort = new AbortController();
					setError("");
					rpc("read", void 0, abort.signal).then((value) => {
						if (abort.signal.aborted) return;
						setData(value);
						setKey(value.route ? modelKey(value.route) : "");
						setEffort(value.route?.reasoning_effort ?? "");
					}).catch((error) => {
						if (!abort.signal.aborted) setError(message(error));
					});
					return () => abort.abort();
				}, [attempt]);
				const selected = data?.models.find((model) => modelKey(model) === key);
				const provider = selected?.provider, model = selected?.model;
				const override = data?.localOverride === true;
				react.useEffect(() => {
					setEfforts(void 0);
					setEffortError("");
					if (!provider || !model || override) return;
					const abort = new AbortController();
					rpc("efforts", {
						provider,
						model
					}, abort.signal).then((value) => {
						if (!abort.signal.aborted) setEfforts(value);
					}).catch((error) => {
						if (!abort.signal.aborted) setEffortError(message(error));
					});
					return () => abort.abort();
				}, [
					provider,
					model,
					override,
					effortAttempt
				]);
				function selectEffort(value) {
					setEffort(value);
					setError("");
					if (!selected || !value || override) {
						builtin.schedule();
						return;
					}
					const route = {
						provider: selected.provider,
						model: selected.model,
						reasoning_effort: value
					};
					builtin.schedule(async () => {
						try {
							const stored = await rpc("save", route);
							setData((current) => current && {
								...current,
								route: stored
							});
							setError("");
						} catch (error) {
							setError(message(error));
						}
					});
				}
				async function selectProfile(next) {
					if (next === activeLocal) return;
					await (activeFlush.current?.() ?? builtin.flush());
					if (next === null && drafts.current.get("")?.original) drafts.current.delete("");
					setActiveLocal(next);
					setError("");
				}
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					style: styles.page,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							style: {
								margin: 0,
								fontSize: 18,
								fontWeight: 600
							},
							children: l.title
						}),
						error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							role: "alert",
							style: styles.error,
							children: [
								error,
								" ",
								!data && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: styles.button,
									onClick: retry,
									children: l.retry
								})
							]
						}),
						!data && !error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							style: styles.muted,
							children: l.loading
						}),
						data && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: styles.layout,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
								"aria-label": l.title,
								style: styles.list,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: styles.group,
										children: l.builtin
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileRow, {
										title: data.role.name,
										subtitle: data.role.description,
										active: activeLocal === void 0,
										disabled: creating,
										select: () => {
											selectProfile(void 0);
										}
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: styles.group,
										children: l.localGroup
									}),
									data.localProfiles.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: styles.muted,
										children: l.noLocal
									}),
									data.localProfiles.map((profile) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProfileRow, {
										title: profile.name + ".toml",
										subtitle: profile.diagnostic ?? profile.description,
										active: activeLocal === profile.name,
										disabled: creating,
										select: () => {
											selectProfile(profile.name);
										}
									}, profile.name)),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										style: styles.button,
										disabled: creating || activeLocal === null,
										onClick: () => {
											selectProfile(null);
										},
										children: l.createProfile
									})
								]
							}), activeLocal !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LocalEditor, {
								name: activeLocal,
								models: data.models,
								l,
								drafts: drafts.current,
								saving: creating,
								setSaving: setCreating,
								activeFlush,
								onSaved: (name, document, isNew) => {
									setData((current) => current && {
										...current,
										localOverride: current.localOverride || name === current.role.name,
										localProfiles: [...current.localProfiles.filter((profile) => profile.name !== name), {
											name,
											description: document.fields.description
										}].sort((a, b) => a.name.localeCompare(b.name))
									});
									if (isNew) setActiveLocal((current) => current === null ? name : current);
								}
							}, activeLocal ?? "") : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: styles.detail,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
										style: {
											margin: 0,
											fontSize: 14
										},
										children: data.role.name
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
										style: styles.field,
										children: [l.description, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
											readOnly: true,
											rows: 3,
											style: {
												...styles.control,
												resize: "vertical"
											},
											value: data.role.description
										})]
									}),
									override ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										style: styles.muted,
										children: l.local
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
										!data.route && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											style: styles.muted,
											children: l.required
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											style: styles.field,
											children: [l.model, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
												"aria-label": l.model,
												style: styles.control,
												value: key,
												disabled: data.models.length === 0,
												onChange: (event) => {
													builtin.schedule();
													setKey(event.target.value);
													setEffort("");
													setEfforts(void 0);
													setEffortError("");
													setError("");
												},
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
														value: "",
														children: data.models.length ? l.chooseModel : l.noModels
													}),
													key && !selected && data.route && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
														value: key,
														disabled: true,
														children: [
															data.route.provider,
															" / ",
															data.route.model,
															" (",
															l.unavailable,
															")"
														]
													}),
													data.models.map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
														value: modelKey(entry),
														children: [
															entry.providerName,
															" / ",
															entry.name
														]
													}, modelKey(entry)))
												]
											})]
										}),
										data.unavailableProviders.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
											style: styles.muted,
											children: [
												l.unavailableProviders,
												" · ",
												data.unavailableProviders.join(", ")
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											style: styles.field,
											children: [l.effort, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
												"aria-label": l.effort,
												style: styles.control,
												value: effort,
												disabled: !efforts?.length,
												onChange: (event) => selectEffort(event.target.value),
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
														value: "",
														children: selected && !efforts && !effortError ? l.loading : l.chooseEffort
													}),
													effort && !efforts?.some((entry) => entry.id === effort) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
														value: effort,
														disabled: true,
														children: [
															effort,
															" (",
															l.unavailable,
															")"
														]
													}),
													efforts?.map((entry) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
														value: entry.id,
														children: entry.name
													}, entry.id))
												]
											})]
										}),
										effortError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
											role: "alert",
											style: styles.error,
											children: [
												effortError,
												" ",
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													style: styles.button,
													onClick: () => {
														setEffortError("");
														setEfforts(void 0);
														retryEfforts();
													},
													children: l.retry
												})
											]
										}),
										efforts?.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											style: styles.muted,
											children: l.noEfforts
										})
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
										style: styles.field,
										children: [l.prompt, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
											readOnly: true,
											rows: 12,
											style: {
												...styles.control,
												resize: "vertical"
											},
											value: data.role.developer_instruction
										})]
									})
								]
							})]
						})
					]
				});
			}
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "dsh-subagent-profiles",
				order: 27,
				label: () => labels[language()].title
			}, Section));
		}
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map