import type { Context } from '@deepseek-ai/cordis';
import type {} from '@deepseek-ai/dsh-client-connection';
import type { KvTable } from '@deepseek-ai/dsh-storage-domain';
import type { ProfileRoute } from './profile-core.js';
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain';
import { z } from 'zod';
import { assertModelRoute, errorDetails, PROFILE_NAME } from './profile-core.js';
import { createLocalProfileDocument, generalPurpose, hasGeneralPurposeOverride, listLocalProfiles, readLocalProfileDocument, replaceLocalProfileDocument } from './profile-store.js';
import { SETTINGS_ENDPOINT } from './settings-protocol.js';

const id = z.string().min(1).max(512).refine(value => value.trim() === value);
const modelRoute = z.strictObject({ provider: id, model: id });
const route = modelRoute.extend({ reasoning_effort: id });
const localName = z.strictObject({ name: z.string().regex(PROFILE_NAME) });
const localCreate = localName.extend({ fields: z.record(z.string(), z.unknown()) });
const localWrite = localCreate.extend({ revision: z.string().regex(/^[0-9a-f]{64}$/) });
export const SETTINGS_KEY = generalPurpose.name;
export const profileSettingsDomain = defineDomain({
  name: 'dsh_subagent_settings', version: 1, layout: 'per-record',
  tables: { routes: domainTable(route) },
});

export function mountProfileSettings(ctx: Context, directory: string, routes: KvTable<string, ProfileRoute>) {
  const llm = ctx.llm;
  const localOverride = () => hasGeneralPurposeOverride(directory);
  const handle = async (request: Request) => {
    const headers = { 'cache-control': 'no-store' };
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return new Response(null, { status: 415, headers });
    }
    const input = z.object({
      type: z.literal('client-request'), method: z.literal(SETTINGS_ENDPOINT),
      rpcId: z.string().min(1).max(256),
      payload: z.object({ method: z.enum(['read', 'readLocal', 'saveLocal', 'createLocal', 'efforts', 'save']), payload: z.unknown().optional() }),
    }).safeParse(await request.json().catch(() => null));
    if (!input.success) return new Response(null, { status: 400, headers });
    const { rpcId, payload } = input.data;
    const reply = (result: unknown) => Response.json({ type: 'server-response', rpcId, result }, { headers });
    try {
      if (payload.method === 'read') {
        const results = await Promise.all(llm.listProviders().map(async provider => {
          try {
            const models = await llm.listModels(provider.id);
            return { models: models.map(model => ({
              provider: provider.id, providerName: provider.name, model: model.id, name: model.name,
            })) };
          } catch { return { unavailable: provider.name }; }
        }));
        const local = listLocalProfiles(directory);
        const localProfiles = [
          ...local.profiles.values(),
          ...[...local.diagnostics].map(([name, error]) => ({ name, diagnostic: error.message })),
        ].sort((a, b) => a.name.localeCompare(b.name));
        return reply({ ok: true, value: {
          role: generalPurpose, route: routes.get(SETTINGS_KEY) ?? null, localOverride: localOverride(), localProfiles,
          models: results.flatMap(result => result.models ?? []),
          unavailableProviders: results.flatMap(result => result.unavailable === undefined ? [] : [result.unavailable]),
        } });
      }
      if (payload.method === 'readLocal') {
        const { name } = localName.parse(payload.payload);
        return reply({ ok: true, value: readLocalProfileDocument(directory, name) });
      }
      if (payload.method === 'saveLocal') {
        const { name, fields, revision } = localWrite.parse(payload.payload);
        request.signal.throwIfAborted();
        return reply({ ok: true, value: replaceLocalProfileDocument(directory, name, fields, revision) });
      }
      if (payload.method === 'createLocal') {
        const { name, fields } = localCreate.parse(payload.payload);
        request.signal.throwIfAborted();
        return reply({ ok: true, value: createLocalProfileDocument(directory, name, fields) });
      }
      if (payload.method === 'efforts') {
        const selected = modelRoute.parse(payload.payload);
        const info = await llm.resolveModelInfo(selected.provider, selected.model, request.signal);
        return reply({ ok: true, value: info.reasoning?.efforts.map(({ id, name }) => ({ id, name })) ?? [] });
      }
      const selected = route.parse(payload.payload);
      if (localOverride()) throw new Error('A local general-purpose.toml takes precedence. Update that file or move it to use this setting.');
      await assertModelRoute(llm, { ...generalPurpose, ...selected }, request.signal);
      request.signal.throwIfAborted();
      await routes.put(SETTINGS_KEY, selected);
      return reply({ ok: true, value: selected });
    } catch (error) {
      const failure = errorDetails(error);
      return reply({ ok: false, error: {
        code: failure.code ?? 'PROFILE_SETTINGS_ERROR',
        message: error instanceof z.ZodError ? 'Invalid profile settings.' : failure.message,
        details: {},
      } });
    }
  };
  // This exact route uses the authenticated, owner-only Connection transport on Web and Desktop.
  ctx.inject(['connection'], scope => scope.effect(() => scope.connection.fetch.register({
    path: '/api/' + SETTINGS_ENDPOINT, methods: ['POST'], requestBody: 'buffered', fetch: handle,
  }), 'dsh-subagent: profile settings API'));
}
