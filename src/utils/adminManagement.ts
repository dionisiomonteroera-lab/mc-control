import { AdminInvitation, AdminPrivilegeRole, AdminRecordItem } from '../types';

export function resolveAdminRoleLabel(
  adminRole?: AdminPrivilegeRole,
  email?: string,
  bootstrapEmail = 'dionisiomonteroera@gmail.com'
): string {
  if (
    adminRole === 'soporte_tecnico' ||
    (email && email.trim().toLowerCase() === bootstrapEmail.trim().toLowerCase())
  ) {
    return 'Soporte Técnico';
  }
  return 'Administrador';
}

export function buildAdminInviteUrl(origin: string, inviteId: string, email: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?adminInvite=${encodeURIComponent(inviteId)}&email=${encodeURIComponent(
    email.trim().toLowerCase()
  )}`;
}

export function validateNewAdminInput(params: {
  displayName: string;
  email: string;
  bootstrapAdminEmail: string;
  existingInvites: AdminInvitation[];
  existingAdmins: AdminRecordItem[];
}): { ok: true; cleanName: string; emailLower: string } | { ok: false; error: string } {
  const cleanName = params.displayName.trim().slice(0, 120);
  const emailLower = params.email.trim().toLowerCase().slice(0, 160);
  const bootstrapLower = params.bootstrapAdminEmail.trim().toLowerCase();

  if (cleanName.length < 2) {
    return { ok: false, error: 'Ingresa el nombre completo del nuevo administrador.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    return { ok: false, error: 'Ingresa un correo electrónico válido.' };
  }
  if (emailLower === bootstrapLower) {
    return {
      ok: false,
      error: 'Ese correo ya pertenece al Soporte Técnico principal del sistema.',
    };
  }
  const hasActiveAdmin = params.existingAdmins.some(
    (a) => a.email.trim().toLowerCase() === emailLower
  );
  if (hasActiveAdmin) {
    return { ok: false, error: 'Ese correo ya tiene acceso activo de administrador.' };
  }
  const hasOpenInvite = params.existingInvites.some(
    (inv) => inv.email.trim().toLowerCase() === emailLower && inv.status !== 'Revocado'
  );
  if (hasOpenInvite) {
    return {
      ok: false,
      error: 'Ya existe una autorización o invitación pendiente/activa para ese correo.',
    };
  }
  return { ok: true, cleanName, emailLower };
}
