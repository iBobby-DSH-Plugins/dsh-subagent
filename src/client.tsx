import * as React from 'react';
import type { ClientConnectionRpc } from '@deepseek-ai/dsh-client-connection/client';
import type { EffortChoice, LocalProfileDocument, LocalProfileFields, ModelRoute, ProfileSettings, SettingsMethods } from './settings-protocol.js';
import { SETTINGS_ENDPOINT } from './settings-protocol.js';

interface ClientContext {
  connection: { rpc: ClientConnectionRpc };
  locale: {
    getSnapshot(): { active: string };
    subscribe(listener: () => void): () => void;
  };
  slots: {
    inject(name: string, register: () => () => void): () => void;
    register(spec: { id: string; name: string; order: number; label(): string }, component: React.ComponentType): () => void;
  };
}

const labels = {
  en: {
    title: 'Subagent profiles', builtin: 'Built-in', description: 'Description', prompt: 'System prompt',
    model: 'Provider / model', chooseModel: 'Select a provider and model', noModels: 'No models are available.',
    effort: 'Reasoning effort', chooseEffort: 'Select a reasoning effort', noEfforts: 'This model exposes no selectable reasoning effort.',
    loading: 'Loading…', retry: 'Retry',
    required: 'Choose a provider, model and reasoning effort to enable this profile.',
    local: 'The local general-purpose.toml takes precedence. Select it under Local profiles to edit it.',
    localGroup: 'Local profiles', noLocal: 'No local profiles.', reload: 'Reload file',
    createProfile: 'Add subagent profile', profileName: 'Profile name', provider: 'Provider', localModel: 'Model',
    whitelist: 'Tool whitelist', blacklist: 'Tool blacklist', enable: 'Enable', addTool: 'Add tool or pattern',
    removeTool: 'Remove', nameHint: 'Use lowercase letters, digits, hyphens or underscores. Start with a letter.', createHint: 'The profile is created automatically when the required fields are complete.', emptyWhitelist: 'An enabled empty whitelist allows only protected and child-local tools.',
    unavailableProviders: 'Model lists unavailable', unavailable: 'Unavailable',
  },
  zh: {
    title: '子代理 Profiles', builtin: '内置', description: '描述', prompt: '系统提示词',
    model: '供应商 / 模型', chooseModel: '选择供应商和模型', noModels: '没有可用的模型。',
    effort: '推理强度', chooseEffort: '选择推理强度', noEfforts: '此模型没有可选的推理强度。',
    loading: '加载中…', retry: '重试',
    required: '选择供应商、模型和推理强度后即可使用此 Profile。',
    local: '同名本地 general-purpose.toml 优先，可在「本地 Profiles」中选择并编辑。',
    localGroup: '本地 Profiles', noLocal: '没有本地 Profile。', reload: '重新读取文件',
    createProfile: '添加子代理 Profile', profileName: 'Profile 名称', provider: '供应商', localModel: '模型',
    whitelist: '工具白名单', blacklist: '工具黑名单', enable: '启用', addTool: '添加工具或通配模式',
    removeTool: '移除', nameHint: '以小写字母开头，可使用小写字母、数字、连字符和下划线。', createHint: '填完必填字段后会自动创建 Profile。', emptyWhitelist: '启用空白名单时，只保留受保护工具和子代理自带的工具。',
    unavailableProviders: '无法加载模型列表的供应商', unavailable: '不可用',
  },
};

const surface = 'var(--dsw-alias-bg-module-platform, #f5f6f7)';
const border = '1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.12))';
const styles = {
  page: { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 760, minWidth: 0, color: 'var(--dsw-alias-label-primary)' },
  layout: { display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, minWidth: 0 },
  list: { flex: '0 0 190px', display: 'grid', gap: 4 },
  group: { padding: '6px 8px 2px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
  row: { display: 'grid', gap: 2, padding: '7px 9px', borderRadius: 8, minWidth: 0,
    textAlign: 'left', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' },
  activeRow: { background: 'var(--dsw-alias-interactive-bg-hover, rgba(38,49,72,.06))' },
  ellipsis: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 11 },
  detail: { flex: '1 1 320px', minWidth: 0, display: 'grid', gap: 12 },
  field: { display: 'grid', gap: 6, minWidth: 0, fontSize: 13 },
  control: { width: '100%', boxSizing: 'border-box', padding: '7px 10px', minHeight: 34, border: '1px solid transparent',
    borderRadius: 8, background: surface, color: 'inherit', font: 'inherit' },
  muted: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
  error: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #c42323)' },
  button: { padding: '5px 12px', minHeight: 32, border, borderRadius: 8, background: 'transparent', color: 'inherit', font: 'inherit' },
} satisfies Record<string, React.CSSProperties>;

const validProfileName = /^[a-z][a-z0-9_-]{0,63}$/;
function modelKey(route: ModelRoute) { return JSON.stringify([route.provider, route.model]); }
function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

// Coalesce keystrokes, serialize writes and send a queued edit when leaving the page.
function useAutoSave() {
  const pending = React.useRef<(() => Promise<void>) | undefined>(undefined);
  const running = React.useRef<Promise<void> | undefined>(undefined);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = React.useCallback(async function drain(all = true): Promise<void> {
    clearTimeout(timer.current);
    if (running.current) {
      await running.current;
      return drain(all);
    }
    const task = pending.current;
    if (!task) return;
    pending.current = undefined;
    running.current = task();
    try { await running.current; }
    finally { running.current = undefined; }
    if (all && pending.current) await drain();
  }, []);
  function schedule(task?: () => Promise<void>) {
    clearTimeout(timer.current);
    pending.current = task;
    if (task) timer.current = setTimeout(() => { void flush(false); }, 500);
  }
  React.useEffect(() => () => { void flush(); }, [flush]);
  return { schedule, flush };
}

export const inject = ['slots', 'connection', 'locale'];
export function apply(ctx: ClientContext) {
  const language = () => ctx.locale.getSnapshot().active.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const subscribe = (notify: () => void) => ctx.locale.subscribe(notify);
  async function rpc<K extends keyof SettingsMethods>(method: K, payload: SettingsMethods[K]['input'], signal?: AbortSignal) {
    const response = await ctx.connection.rpc.call('/api', SETTINGS_ENDPOINT, { method, payload }, signal);
    if (!response.ok) throw new Error(response.error.message);
    return response.value as SettingsMethods[K]['output'];
  }

  type Labels = typeof labels.en;
  type Draft = { original?: LocalProfileDocument; name: string; fields: LocalProfileFields };
  function ProfileRow({ title, subtitle, active, disabled, select }: {
    title: string; subtitle?: string; active: boolean; disabled: boolean; select: () => void;
  }) {
    return <button type="button" title={subtitle || title} aria-pressed={active} disabled={disabled} onClick={select}
      style={{ ...styles.row, border: active ? border : '1px solid transparent', ...(active ? styles.activeRow : {}) }}>
      <span style={{ ...styles.ellipsis, fontSize: 13, fontWeight: 500 }}>{title}</span>
      {subtitle && <span style={{ ...styles.muted, ...styles.ellipsis }}>{subtitle}</span>}
    </button>;
  }

  function ToolListField({ label, values, change, l, disabled, emptyHint }: {
    label: string; values?: readonly string[]; change: (next: string[] | undefined) => void;
    l: Labels; disabled: boolean; emptyHint?: string;
  }) {
    return <fieldset style={{ ...styles.field, border: 0, margin: 0, padding: 0 }} disabled={disabled}>
      <legend style={{ padding: 0, marginBottom: 6, fontWeight: 500 }}>{label}</legend>
      <label><input type="checkbox" aria-label={l.enable + ' ' + label} checked={values !== undefined}
        onChange={event => change(event.target.checked ? [] : undefined)} /> {l.enable}</label>
      {values?.map((entry, index) => <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input style={styles.control} required aria-label={label + ' ' + (index + 1)} value={entry} onChange={event => {
          const next = [...values];
          next[index] = event.target.value;
          change(next);
        }} />
        <button type="button" style={styles.button} aria-label={l.removeTool + ' ' + label + ' ' + (index + 1)}
          onClick={() => change(values.filter((_, item) => item !== index))}>{l.removeTool}</button>
      </div>)}
      {values?.length === 0 && emptyHint && <p style={styles.muted}>{emptyHint}</p>}
      {values !== undefined && <button type="button" style={{ ...styles.button, justifySelf: 'start' }}
        onClick={() => change([...values, ''])}>{l.addTool}</button>}
    </fieldset>;
  }

  function LocalEditor({ name, models, l, drafts, saving, setSaving, onSaved, activeFlush }: {
    name: string | null; models: ProfileSettings['models']; l: Labels; drafts: Map<string, Draft>; saving: boolean;
    setSaving: (value: boolean) => void; onSaved: (name: string, document: LocalProfileDocument, isNew: boolean) => void;
    activeFlush: React.MutableRefObject<(() => Promise<void>) | undefined>;
  }) {
    const cacheKey = name ?? '';
    const [draft, setDraft] = React.useState(() => drafts.get(cacheKey) ?? (name === null
      ? { name: '', fields: { provider: '', model: '', reasoning_effort: '' } } : undefined));
    const [load, reload] = React.useReducer((value: number) => value + 1, 0);
    const [error, setError] = React.useState('');
    const { schedule, flush } = useAutoSave();
    React.useEffect(() => {
      activeFlush.current = flush;
      return () => { if (activeFlush.current === flush) activeFlush.current = undefined; };
    }, [activeFlush, flush]);
    const [reading, setReading] = React.useState(false);
    const [efforts, setEfforts] = React.useState<EffortChoice[]>([]);
    const choiceId = React.useId();

    React.useEffect(() => {
      if (name === null || load === 0 && drafts.has(name)) return;
      const abort = new AbortController();
      setReading(true);
      void rpc('readLocal', { name }, abort.signal).then(original => {
        if (abort.signal.aborted) return;
        const next = { name, original, fields: original.fields };
        drafts.set(name, next);
        setDraft(next);
      }).catch(error => { if (!abort.signal.aborted) setError(message(error)); })
        .finally(() => { if (!abort.signal.aborted) setReading(false); });
      return () => abort.abort();
    }, [name, load, drafts]);

    const provider = draft?.fields.provider, model = draft?.fields.model;
    const listedModel = models.some(entry => entry.provider === provider && entry.model === model);
    React.useEffect(() => {
      setEfforts([]);
      if (!listedModel || !provider || !model) return;
      const abort = new AbortController();
      void rpc('efforts', { provider, model }, abort.signal).then(value => {
        if (!abort.signal.aborted) setEfforts(value);
      }).catch(() => { /* Exact IDs remain editable when discovery fails. */ });
      return () => abort.abort();
    }, [provider, model, listedModel]);

    function update(next: Draft) {
      drafts.set(cacheKey, next);
      setDraft(next);
      setError('');
      const { fields } = next;
      const valid = validProfileName.test(next.name)
        && [fields.provider, fields.model, fields.reasoning_effort].every(value => value.trim())
        && [fields.tool_whitelist, fields.tool_blacklist].every(list => list?.every(value => value.trim()) ?? true);
      schedule(valid ? () => save(next) : undefined);
    }

    async function save(snapshot: Draft) {
      const { name: profileName, fields } = snapshot;
      const current = drafts.get(cacheKey);
      const original = current?.original;
      if (original && JSON.stringify(fields) === JSON.stringify(original.fields)) return;
      const isNew = !original;
      if (isNew) setSaving(true);
      try {
        const document = original
          ? await rpc('saveLocal', { name: profileName, fields, revision: original.revision })
          : await rpc('createLocal', { name: profileName, fields });
        const latest = drafts.get(cacheKey);
        const next = { name: profileName, original: document, fields: latest === snapshot ? document.fields : latest?.fields ?? document.fields };
        drafts.set(cacheKey, next);
        drafts.set(profileName, next);
        setDraft(next);
        setError('');
        onSaved(profileName, document, isNew);
      } catch (error) { setError(message(error)); }
      finally { if (isNew) setSaving(false); }
    }

    return <div style={styles.detail}>
      <h3 style={{ margin: 0, fontSize: 14, overflowWrap: 'anywhere' }}>{name ?? l.createProfile}</h3>
      {error && <p role="alert" style={styles.error}>{error}</p>}
      {!draft && !error && <p role="status" style={styles.muted}>{l.loading}</p>}
      {name === null && <p style={styles.muted}>{l.createHint}</p>}
      {draft && <fieldset disabled={saving || reading} style={{ ...styles.detail, border: 0, padding: 0, margin: 0 }}>
        {draft.original?.diagnostic && <p role="status" style={styles.muted}>{draft.original.diagnostic}</p>}
        {name === null && <label style={styles.field}>{l.profileName}
          <input aria-label={l.profileName} style={styles.control} required
            pattern="[a-z][a-z0-9_\-]{0,63}" maxLength={64} placeholder="code-reviewer" value={draft.name}
            onChange={event => update({ ...draft, name: event.target.value })} />
        </label>}
        {name === null && draft.name && !validProfileName.test(draft.name) &&
          <p style={styles.muted}>{l.nameHint}</p>}
        <label style={styles.field}>{l.provider}
          <input aria-label={l.provider} required list={choiceId + '-providers'} style={styles.control} value={draft.fields.provider}
            onChange={event => update({ ...draft, fields: { ...draft.fields, provider: event.target.value, model: '', reasoning_effort: '' } })} />
        </label>
        <datalist id={choiceId + '-providers'}>
          {[...new Map(models.map(entry => [entry.provider, entry.providerName]))].map(([id, title]) =>
            <option key={id} value={id} label={title} />)}
        </datalist>
        <label style={styles.field}>{l.localModel}
          <input aria-label={l.localModel} required list={choiceId + '-models'} style={styles.control} value={draft.fields.model}
            onChange={event => update({ ...draft, fields: { ...draft.fields, model: event.target.value, reasoning_effort: '' } })} />
        </label>
        <datalist id={choiceId + '-models'}>
          {models.filter(entry => entry.provider === provider).map(entry => <option key={entry.model} value={entry.model} label={entry.name} />)}
        </datalist>
        <label style={styles.field}>{l.effort}
          <input aria-label={l.effort} required list={choiceId + '-efforts'} style={styles.control} value={draft.fields.reasoning_effort}
            onChange={event => update({ ...draft, fields: { ...draft.fields, reasoning_effort: event.target.value } })} />
        </label>
        <datalist id={choiceId + '-efforts'}>
          {efforts.map(entry => <option key={entry.id} value={entry.id} label={entry.name} />)}
        </datalist>
        <label style={styles.field}>{l.description}
          <textarea aria-label={l.description} rows={2} style={{ ...styles.control, resize: 'vertical' }} value={draft.fields.description ?? ''}
            onChange={event => update({ ...draft, fields: { ...draft.fields, description: event.target.value } })} />
        </label>
        <label style={styles.field}>{l.prompt}
          <textarea aria-label={l.prompt} rows={9} style={{ ...styles.control, resize: 'vertical' }} value={draft.fields.developer_instruction ?? ''}
            onChange={event => update({ ...draft, fields: { ...draft.fields, developer_instruction: event.target.value } })} />
        </label>
        <ToolListField l={l} label={l.whitelist} values={draft.fields.tool_whitelist} disabled={saving || reading}
          emptyHint={l.emptyWhitelist} change={tool_whitelist => update({ ...draft, fields: { ...draft.fields, tool_whitelist } })} />
        <ToolListField l={l} label={l.blacklist} values={draft.fields.tool_blacklist} disabled={saving || reading}
          change={tool_blacklist => update({ ...draft, fields: { ...draft.fields, tool_blacklist } })} />
      </fieldset>}
      {name !== null && <button type="button" style={{ ...styles.button, justifySelf: 'start' }}
        disabled={saving || reading} onClick={async () => {
          await flush();
          setError('');
          reload();
        }}>{l.reload}</button>}
    </div>;
  }

  function Section() {
    const l = labels[React.useSyncExternalStore(subscribe, language)];
    const [data, setData] = React.useState<ProfileSettings>();
    const [creating, setCreating] = React.useState(false);
    const activeFlush = React.useRef<(() => Promise<void>) | undefined>(undefined);
    const builtin = useAutoSave();
    const [activeLocal, setActiveLocal] = React.useState<string | null>();
    const drafts = React.useRef(new Map<string, Draft>());
    const [key, setKey] = React.useState('');
    const [effort, setEffort] = React.useState('');
    const [efforts, setEfforts] = React.useState<EffortChoice[]>();
    const [effortError, setEffortError] = React.useState('');
    const [error, setError] = React.useState('');
    const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
    const [effortAttempt, retryEfforts] = React.useReducer((value: number) => value + 1, 0);


    React.useEffect(() => {
      const abort = new AbortController();
      setError('');
      void rpc('read', undefined, abort.signal).then(value => {
        if (abort.signal.aborted) return;
        setData(value);
        setKey(value.route ? modelKey(value.route) : '');
        setEffort(value.route?.reasoning_effort ?? '');
      }).catch(error => { if (!abort.signal.aborted) setError(message(error)); });
      return () => abort.abort();
    }, [attempt]);

    const selected = data?.models.find(model => modelKey(model) === key);
    const provider = selected?.provider, model = selected?.model;
    const override = data?.localOverride === true;
    React.useEffect(() => {
      setEfforts(undefined);
      setEffortError('');
      if (!provider || !model || override) return;
      const abort = new AbortController();
      void rpc('efforts', { provider, model }, abort.signal).then(value => {
        if (!abort.signal.aborted) setEfforts(value);
      }).catch(error => { if (!abort.signal.aborted) setEffortError(message(error)); });
      return () => abort.abort();
    }, [provider, model, override, effortAttempt]);

    function selectEffort(value: string) {
      setEffort(value);
      setError('');
      if (!selected || !value || override) {
        builtin.schedule();
        return;
      }
      const route = { provider: selected.provider, model: selected.model, reasoning_effort: value };
      builtin.schedule(async () => {
        try {
          const stored = await rpc('save', route);
          setData(current => current && { ...current, route: stored });
          setError('');
        } catch (error) { setError(message(error)); }
      });
    }

    async function selectProfile(next: string | null | undefined) {
      if (next === activeLocal) return;
      await (activeFlush.current?.() ?? builtin.flush());
      if (next === null && drafts.current.get('')?.original) drafts.current.delete('');
      setActiveLocal(next);
      setError('');
    }

    return <section style={styles.page}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{l.title}</h2>
      {error && <div role="alert" style={styles.error}>{error} {!data &&
        <button type="button" style={styles.button} onClick={retry}>{l.retry}</button>}</div>}
      {!data && !error && <p role="status" style={styles.muted}>{l.loading}</p>}
      {data && <div style={styles.layout}>
        <aside aria-label={l.title} style={styles.list}>
          <span style={styles.group}>{l.builtin}</span>
          <ProfileRow title={data.role.name} subtitle={data.role.description} active={activeLocal === undefined}
            disabled={creating} select={() => { void selectProfile(undefined); }} />
          <span style={styles.group}>{l.localGroup}</span>
          {data.localProfiles.length === 0 && <span style={styles.muted}>{l.noLocal}</span>}
          {data.localProfiles.map(profile => <ProfileRow key={profile.name} title={profile.name + '.toml'}
            subtitle={profile.diagnostic ?? profile.description} active={activeLocal === profile.name}
            disabled={creating} select={() => { void selectProfile(profile.name); }} />)}
          <button type="button" style={styles.button} disabled={creating || activeLocal === null}
            onClick={() => { void selectProfile(null); }}>{l.createProfile}</button>
        </aside>
        {activeLocal !== undefined
          ? <LocalEditor key={activeLocal ?? ''} name={activeLocal} models={data.models} l={l} drafts={drafts.current}
              saving={creating} setSaving={setCreating} activeFlush={activeFlush} onSaved={(name, document, isNew) => {
                setData(current => current && {
                  ...current,
                  localOverride: current.localOverride || name === current.role.name,
                  localProfiles: [
                    ...current.localProfiles.filter(profile => profile.name !== name),
                    { name, description: document.fields.description },
                  ].sort((a, b) => a.name.localeCompare(b.name)),
                });
                if (isNew) setActiveLocal(current => current === null ? name : current);
              }} />
          : <div style={styles.detail}>
          <h3 style={{ margin: 0, fontSize: 14 }}>{data.role.name}</h3>
          <label style={styles.field}>{l.description}
            <textarea readOnly rows={3} style={{ ...styles.control, resize: 'vertical' }} value={data.role.description} />
          </label>
          {override ? <p style={styles.muted}>{l.local}</p> : <>
            {!data.route && <p style={styles.muted}>{l.required}</p>}
            <label style={styles.field}>{l.model}
              <select aria-label={l.model} style={styles.control} value={key} disabled={data.models.length === 0} onChange={event => {
                builtin.schedule();
                setKey(event.target.value); setEffort(''); setEfforts(undefined); setEffortError(''); setError('');
              }}>
                <option value="">{data.models.length ? l.chooseModel : l.noModels}</option>
                {key && !selected && data.route && <option value={key} disabled>
                  {data.route.provider} / {data.route.model} ({l.unavailable})
                </option>}
                {data.models.map(entry => <option key={modelKey(entry)} value={modelKey(entry)}>
                  {entry.providerName} / {entry.name}
                </option>)}
              </select>
            </label>
            {data.unavailableProviders.length > 0 &&
              <p style={styles.muted}>{l.unavailableProviders} · {data.unavailableProviders.join(', ')}</p>}
            <label style={styles.field}>{l.effort}
              <select aria-label={l.effort} style={styles.control} value={effort} disabled={!efforts?.length}
                onChange={event => selectEffort(event.target.value)}>
                <option value="">{selected && !efforts && !effortError ? l.loading : l.chooseEffort}</option>
                {effort && !efforts?.some(entry => entry.id === effort) &&
                  <option value={effort} disabled>{effort} ({l.unavailable})</option>}
                {efforts?.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
            {effortError && <p role="alert" style={styles.error}>{effortError} <button type="button" style={styles.button}
              onClick={() => { setEffortError(''); setEfforts(undefined); retryEfforts(); }}>{l.retry}</button></p>}
            {efforts?.length === 0 && <p style={styles.muted}>{l.noEfforts}</p>}
          </>}
          <label style={styles.field}>{l.prompt}
            <textarea readOnly rows={12} style={{ ...styles.control, resize: 'vertical' }} value={data.role.developer_instruction} />
          </label>
        </div>}
      </div>}
    </section>;
  }
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'dsh-subagent-profiles', order: 27, label: () => labels[language()].title,
  }, Section));
}
