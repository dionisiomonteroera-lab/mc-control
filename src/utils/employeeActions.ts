export interface EmployeeDeletionTarget {
  collection:
    | 'employees'
    | 'payroll'
    | 'invitations'
    | 'events'
    | 'observations'
    | 'overtimeRequests'
    | 'users';
  id: string;
}

export function pickNextSelectedEmployeeId(
  employees: readonly { id: string }[],
  deletedId: string
): string {
  const deletedIndex = employees.findIndex((e) => e.id === deletedId);
  const remaining = employees.filter((e) => e.id !== deletedId);
  if (remaining.length === 0) return '';
  if (deletedIndex < 0) return remaining[0].id;
  const nextIndex = Math.min(deletedIndex, remaining.length - 1);
  return remaining[nextIndex].id;
}

export function collectEmployeeRelatedDeletions(params: {
  employeeId: string;
  authUid?: string;
  currentAdminUid?: string;
  invitationIds: readonly string[];
  eventIds: readonly string[];
  observationIds: readonly string[];
  overtimeRequestIds: readonly string[];
}): EmployeeDeletionTarget[] {
  const targets: EmployeeDeletionTarget[] = [];
  const seen = new Set<string>();

  const pushTarget = (collection: EmployeeDeletionTarget['collection'], id?: string) => {
    const cleanId = (id || '').trim();
    if (!cleanId) return;
    const key = `${collection}/${cleanId}`;
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ collection, id: cleanId });
  };

  pushTarget('employees', params.employeeId);
  pushTarget('payroll', params.employeeId);

  for (const id of params.invitationIds) pushTarget('invitations', id);
  for (const id of params.eventIds) pushTarget('events', id);
  for (const id of params.observationIds) pushTarget('observations', id);
  for (const id of params.overtimeRequestIds) pushTarget('overtimeRequests', id);

  if (
    params.authUid &&
    params.authUid.trim() &&
    params.authUid.trim() !== (params.currentAdminUid || '').trim()
  ) {
    pushTarget('users', params.authUid);
  }

  return targets;
}

export function chunkItems<T>(items: readonly T[], size = 450): T[][] {
  const safeSize = Math.max(1, Math.floor(size));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}
