import { accessibleAccess, privateAccess } from './github.js';

// An unset optional token may select a public scan. Never broaden a named
// selection or retry a failed private request with public credentials.
export function resolvePrivateAccess(
  scope: string = 'selected',
  names: string | undefined,
  credential: string | undefined,
  publicToken: string | undefined,
) {
  if (scope === 'accessible') {
    if (names?.trim()) throw new Error('Do not combine accessible scope with private names.');
    if (!credential) return undefined;
    return accessibleAccess(credential.trim(), publicToken);
  }
  if (scope !== 'selected') throw new Error('Expected private-scope selected or accessible.');
  return privateAccess(
    names?.split(',').map((s) => s.trim()) ?? [],
    credential?.trim(),
    publicToken,
  );
}
