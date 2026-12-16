/**
 * Firestore Rules Verification Suite (Dirty Dozen Specification)
 * Reference verification matrix for /annonces/{annonceId} and /admins/{adminUid}.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  { id: 1, name: 'Unauthenticated Create', operation: 'create', path: '/annonces/annonce_1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-Admin Authenticated Create', operation: 'create', path: '/annonces/annonce_2', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Admin Email Spoof', operation: 'create', path: '/annonces/annonce_3', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Public Draft Leak (get)', operation: 'get', path: '/annonces/draft_1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Public Draft Leak (list)', operation: 'list', path: '/annonces', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow Key Injection', operation: 'create', path: '/annonces/annonce_4', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Author UID Spoofing', operation: 'create', path: '/annonces/annonce_5', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Timestamp Forgery', operation: 'create', path: '/annonces/annonce_6', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable Field Tampering', operation: 'update', path: '/annonces/annonce_1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'ID Poisoning', operation: 'create', path: '/annonces/' + 'a'.repeat(200), expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Value Poisoning / Oversized Payload', operation: 'create', path: '/annonces/annonce_7', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Privilege Escalation on /admins', operation: 'create', path: '/admins/attacker_uid', expected: 'PERMISSION_DENIED' },
];
