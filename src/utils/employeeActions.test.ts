import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkItems,
  collectEmployeeRelatedDeletions,
  pickNextSelectedEmployeeId,
} from './employeeActions';

test('pickNextSelectedEmployeeId selects next sibling or falls back cleanly', () => {
  const list = [{ id: 'emp-1' }, { id: 'emp-2' }, { id: 'emp-3' }];

  assert.equal(pickNextSelectedEmployeeId(list, 'emp-1'), 'emp-2');
  assert.equal(pickNextSelectedEmployeeId(list, 'emp-2'), 'emp-3');
  assert.equal(pickNextSelectedEmployeeId(list, 'emp-3'), 'emp-2');
  assert.equal(pickNextSelectedEmployeeId([{ id: 'emp-1' }], 'emp-1'), '');
  assert.equal(pickNextSelectedEmployeeId([], 'emp-1'), '');
});

test('collectEmployeeRelatedDeletions deduplicates docs and protects current admin uid', () => {
  const targets = collectEmployeeRelatedDeletions({
    employeeId: 'emp-10',
    authUid: 'uid-admin-self',
    currentAdminUid: 'uid-admin-self',
    invitationIds: ['inv-1', 'inv-1'],
    eventIds: ['ev-1', 'ev-2'],
    observationIds: ['obs-1'],
    overtimeRequestIds: ['ot-1'],
  });

  assert.deepEqual(targets, [
    { collection: 'employees', id: 'emp-10' },
    { collection: 'payroll', id: 'emp-10' },
    { collection: 'invitations', id: 'inv-1' },
    { collection: 'events', id: 'ev-1' },
    { collection: 'events', id: 'ev-2' },
    { collection: 'observations', id: 'obs-1' },
    { collection: 'overtimeRequests', id: 'ot-1' },
  ]);

  const withUser = collectEmployeeRelatedDeletions({
    employeeId: 'emp-11',
    authUid: 'uid-worker-2',
    currentAdminUid: 'uid-admin-self',
    invitationIds: [],
    eventIds: [],
    observationIds: [],
    overtimeRequestIds: [],
  });

  assert.ok(withUser.some((t) => t.collection === 'users' && t.id === 'uid-worker-2'));
});

test('chunkItems splits arrays safely within Firestore batch limits', () => {
  const items = Array.from({ length: 10 }, (_, idx) => idx);
  const chunks = chunkItems(items, 4);
  assert.deepEqual(chunks, [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [8, 9],
  ]);
});
