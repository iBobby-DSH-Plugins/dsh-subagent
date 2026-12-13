import { Button, IconChevronDownOutlineRegular, Input, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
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
    title: 'Subagent profiles', intro: 'Choose a model and reasoning effort for the built-in profile, or create local profiles with their own instructions and tools.', builtin: 'Built-in', description: 'Description', prompt: 'System prompt',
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
    title: '子代理 Profiles', intro: '为内置子代理选择模型和推理强度，或新建本地 Profile，单独设置提示词和工具权限。', builtin: '内置', description: '描述', prompt: '系统提示词',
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
  page: { display: 'flex', flexDirection: 'column', gap: 24, height: "100%", maxWidth: 720, minWidth: 0, color: 'var(--dsw-alias-label-primary)' },
  layout: { display: 'flex', alignItems: 'stretch', flexWrap: 'wrap', flex: '1 1 auto', gap: 16, minWidth: 0, minHeight: 0 },
  list: { flex: '0 0 190px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 },
  group: { padding: '6px 8px 2px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
  row: { display: 'grid', gap: 2, padding: '7px 9px', borderRadius: 8, minWidth: 0,
    textAlign: 'left', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' },
  activeRow: { background: 'var(--dsw-alias-interactive-bg-hover, rgba(38,49,72,.06))' },
  ellipsis: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: '16px', fontSize: 11 },
  detail: { flex: '1 1 320px', minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 12 },
  field: { display: 'grid', gap: 6, minWidth: 0, fontSize: 13, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' },
  control: { width: '100%', boxSizing: 'border-box', padding: '7px 10px', minHeight: 34, border: '1px solid transparent',
    borderRadius: 8, background: surface, color: 'var(--dsw-alias-label-primary)', font: 'inherit' },
  muted: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
  error: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #c42323)' },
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
    const [hover, setHover] = React.useState(false);
    return <button type="button" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} title={subtitle || title} aria-pressed={active} disabled={disabled} onClick={select}
      style={{ ...styles.row, border: active ? border : '1px solid transparent', ...(active || hover ? styles.activeRow : {}) }}>
      <span style={{ ...styles.ellipsis, fontSize: 13, lineHeight: "18px", fontWeight: 500 }}>{title}</span>
      {subtitle && <span style={{ ...styles.ellipsis, color: "var(--dsw-alias-label-caption)" }}>{subtitle}</span>}
    </button>;
  }

  function RouteMenu({label, value, placeholder, options, select}: {
    label: string; value: string; placeholder: string;
    options: {id: string; label: string}[]; select: (id: string) => void;
  }) {
    const [open, setOpen] = React.useState(false);
    const selected = options.find(option => option.id === value);
    return <div style={styles.field}>{label}
      <Menu portal align="end" open={open} onClose={() => setOpen(false)} items={options} selectedId={value}
        onSelect={id => { setOpen(false); if (id !== value) select(id); }}
        anchor={<Button variant="outline" aria-label={label} aria-haspopup="menu" aria-expanded={open}
          disabled={!options.length} onClick={() => setOpen(!open)}
          style={{ width: '100%', minWidth: 0, justifyContent: 'space-between' }}>
          <span style={{ ...styles.ellipsis, fontSize: 13 }}>{selected?.label ?? placeholder}</span>
          <IconChevronDownOutlineRegular />
        </Button>} />
    </div>;
  }

  function ToolListField({ label, values, change, l, disabled, emptyHint }: {
    label: string; values?: readonly string[]; change: (next: string[] | undefined) => void;
    l: Labels; disabled: boolean; emptyHint?: string;
  }) {
    return <fieldset style={{ ...styles.field, border: 0, margin: 0, padding: 0 }} disabled={disabled}>
      <legend style={{ padding: 0, marginBottom: 6, fontWeight: 500 }}>{label}</legend>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{l.enable}
        <Switch label={l.enable + ' ' + label} checked={values !== undefined} disabled={disabled}
          onChange={enabled => change(enabled ? [] : undefined)} /></div>
      {values?.map((entry, index) => <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Input required aria-label={label + ' ' + (index + 1)} value={entry} onChange={event => {
          const next = [...values];
          next[index] = event.target.value;
          change(next);
        }} />
        <Button size="sm" variant="outline" aria-label={l.removeTool + ' ' + label + ' ' + (index + 1)}
          onClick={() => change(values.filter((_, item) => item !== index))}>{l.removeTool}</Button>
      </div>)}
      {values?.length === 0 && emptyHint && <p style={styles.muted}>{emptyHint}</p>}
      {values !== undefined && <Button size="sm" variant="outline" style={{ justifySelf: 'start' }}
        onClick={() => change([...values, ''])}>{l.addTool}</Button>}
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
      <h3 style={{ margin: 0, fontSize: 14, lineHeight: "22px", fontWeight: 500, overflowWrap: 'anywhere' }}>{name ?? l.createProfile}</h3>
      {error && <p role="alert" style={styles.error}>{error}</p>}
      {!draft && !error && <p role="status" style={styles.muted}>{l.loading}</p>}
      {name === null && <p style={styles.muted}>{l.createHint}</p>}
      {draft && <fieldset disabled={saving || reading} style={{ ...styles.detail, border: 0, padding: 0, margin: 0 }}>
        {draft.original?.diagnostic && <p role="status" style={styles.muted}>{draft.original.diagnostic}</p>}
        {name === null && <label style={styles.field}>{l.profileName}
          <Input aria-label={l.profileName} required
            pattern="[a-z][a-z0-9_\-]{0,63}" maxLength={64} placeholder="code-reviewer" value={draft.name}
            onChange={event => update({ ...draft, name: event.target.value })} />
        </label>}
        {name === null && draft.name && !validProfileName.test(draft.name) &&
          <p style={styles.muted}>{l.nameHint}</p>}
        <label style={styles.field}>{l.provider}
          <Input aria-label={l.provider} required list={choiceId + '-providers'} value={draft.fields.provider}
            onChange={event => update({ ...draft, fields: { ...draft.fields, provider: event.target.value, model: '', reasoning_effort: '' } })} />
        </label>
        <datalist id={choiceId + '-providers'}>
          {[...new Map(models.map(entry => [entry.provider, entry.providerName]))].map(([id, title]) =>
            <option key={id} value={id} label={title} />)}
        </datalist>
        <label style={styles.field}>{l.localModel}
          <Input aria-label={l.localModel} required list={choiceId + '-models'} value={draft.fields.model}
            onChange={event => update({ ...draft, fields: { ...draft.fields, model: event.target.value, reasoning_effort: '' } })} />
        </label>
        <datalist id={choiceId + '-models'}>
          {models.filter(entry => entry.provider === provider).map(entry => <option key={entry.model} value={entry.model} label={entry.name} />)}
        </datalist>
        <label style={styles.field}>{l.effort}
          <Input aria-label={l.effort} required list={choiceId + '-efforts'} value={draft.fields.reasoning_effort}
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
      {name !== null && <Button size="sm" variant="outline" style={{ justifySelf: 'start' }}
        disabled={saving || reading} onClick={async () => {
          await flush();
          setError('');
          reload();
        }}>{l.reload}</Button>}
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
        <h2 style={{ margin: 0, fontSize: 16, lineHeight: "24px", fontWeight: 500 }}>{l.title}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: 'var(--dsw-alias-label-tertiary)' }}>{l.intro}</p>
      </div>
      {error && <div role="alert" style={styles.error}>{error} {!data &&
        <Button size="sm" variant="outline" onClick={retry}>{l.retry}</Button>}</div>}
      {!data && !error && <p role="status" style={styles.muted}>{l.loading}</p>}
      {data && <div style={styles.layout}>
        <aside aria-label={l.title} style={styles.list}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
            <span style={styles.group}>{l.builtin}</span>
            <ProfileRow title={data.role.name} subtitle={data.role.description} active={activeLocal === undefined}
              disabled={creating} select={() => { void selectProfile(undefined); }} />
            <span style={styles.group}>{l.localGroup}</span>
            {data.localProfiles.length === 0 && <span style={styles.muted}>{l.noLocal}</span>}
            {data.localProfiles.map(profile => <ProfileRow key={profile.name} title={profile.name + '.toml'}
              subtitle={profile.diagnostic ?? profile.description} active={activeLocal === profile.name}
              disabled={creating} select={() => { void selectProfile(profile.name); }} />)}
          </div>
          <Button size="sm" variant="outline" disabled={creating || activeLocal === null}
            onClick={() => { void selectProfile(null); }}>+ {l.createProfile}</Button>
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
          <h3 style={{ margin: 0, fontSize: 14, lineHeight: "22px", fontWeight: 500 }}>{data.role.name}</h3>
          <label style={styles.field}>{l.description}
            <textarea readOnly rows={3} style={{ ...styles.control, resize: 'vertical' }} value={data.role.description} />
          </label>
          {override ? <p style={styles.muted}>{l.local}</p> : <>
            {!data.route && <p style={styles.muted}>{l.required}</p>}
            <RouteMenu label={l.model} value={key}
              placeholder={key && !selected && data.route ? data.route.provider + ' / ' + data.route.model + ' (' + l.unavailable + ')' : data.models.length ? l.chooseModel : l.noModels}
              options={data.models.map(entry => ({ id: modelKey(entry), label: entry.providerName + ' / ' + entry.name }))}
              select={id => {
                builtin.schedule();
                setKey(id); setEffort(''); setEfforts(undefined); setEffortError(''); setError('');
              }} />
            {data.unavailableProviders.length > 0 &&
              <p style={styles.muted}>{l.unavailableProviders} · {data.unavailableProviders.join(', ')}</p>}
            <RouteMenu label={l.effort} value={effort}
              placeholder={selected && !efforts && !effortError ? l.loading : effort ? effort + ' (' + l.unavailable + ')' : l.chooseEffort}
              options={(efforts ?? []).map(entry => ({ id: entry.id, label: entry.name }))} select={selectEffort} />
            {effortError && <p role="alert" style={styles.error}>{effortError} <Button size="sm" variant="outline"
              onClick={() => { setEffortError(''); setEfforts(undefined); retryEfforts(); }}>{l.retry}</Button></p>}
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
    name: 'settings.section', id: 'dsh-subagent-profiles', order: 1040, label: () => labels[language()].title,
  }, Section));
}
