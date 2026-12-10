import type { Profile, ProfileRoute } from './profile-core.js';

export const SETTINGS_ENDPOINT = 'dsh-subagent';
export type ModelRoute = Pick<ProfileRoute, 'provider' | 'model'>;
export interface RouteModel extends ModelRoute {
  providerName: string;
  name: string;
}
export interface EffortChoice { id: string; name: string }
export interface LocalProfileSummary { name: string; description?: string; diagnostic?: string }
export type LocalProfileFields = Omit<Profile, 'name'>;
export interface LocalProfileDocument { fields: LocalProfileFields; revision: string; diagnostic?: string }
export interface ProfileSettings {
  role: { name: string; description: string; developer_instruction: string };
  route: ProfileRoute | null;
  localOverride: boolean;
  localProfiles: LocalProfileSummary[];
  models: RouteModel[];
  unavailableProviders: string[];
}
export interface SettingsMethods {
  read: { input: undefined; output: ProfileSettings };
  readLocal: { input: { name: string }; output: LocalProfileDocument };
  saveLocal: {
    input: LocalProfileDocument & { name: string };
    output: LocalProfileDocument;
  };
  createLocal: { input: { name: string; fields: LocalProfileFields }; output: LocalProfileDocument };
  efforts: { input: ModelRoute; output: EffortChoice[] };
  save: { input: ProfileRoute; output: ProfileRoute };
}
