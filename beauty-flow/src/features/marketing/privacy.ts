import { CONTACT_EMAIL } from './components/site';

/**
 * Privacy policies, one per jurisdiction (lowercase country code). Each one's text lives in
 * public/locales/<lng>/marketing.json under privacy.policies.<code>, in every locale.
 * To add a country (e.g. France / RGPD): add its code here + that translation block. No component change.
 */
export const PRIVACY_POLICIES = ['dz'] as const;
export type PrivacyPolicy = (typeof PRIVACY_POLICIES)[number];
/** Shown on /privacy and for any country without its own policy. */
export const DEFAULT_PRIVACY_POLICY: PrivacyPolicy = 'dz';

/**
 * Facts interpolated into the policy texts ({{name}}, {{anpdp}}…).
 * Empty = not known yet: every sentence or list item using it is left out of the page. Fill them when available.
 */
export const PRIVACY_FACTS: Record<string, string> = {
  name: 'Saloneo', // legal entity name, once registered
  registration: '', // RC / NIF numbers
  address: '', // registered office address
  email: CONTACT_EMAIL,
  anpdp: '', // ANPDP declaration / authorization number
};

export type PolicySection = { title: string; body?: string[]; list?: string[] };

/** Fills {{facts}} into raw (uninterpolated) sections, dropping each sentence or item whose fact is empty. */
export function fillPolicy(sections: PolicySection[], facts: Record<string, string> = PRIVACY_FACTS): PolicySection[] {
  const fill = (lines?: string[]) => lines
    ?.filter((s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].every(([, k]) => facts[k]))
    .map((s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => facts[k]));
  return sections.map((s) => ({ ...s, body: fill(s.body), list: fill(s.list) }));
}

export const privacyPolicyFor = (country?: string): PrivacyPolicy =>
  PRIVACY_POLICIES.find((c) => c === country?.toLowerCase()) ?? DEFAULT_PRIVACY_POLICY;
