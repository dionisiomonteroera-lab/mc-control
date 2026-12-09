import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminInviteUrl,
  resolveAdminRoleLabel,
  validateNewAdminInput,
} from './adminManagement';

test('resolveAdminRoleLabel identifies Soporte Técnico vs Administrador', () => {
  assert.equal(resolveAdminRoleLabel('soporte_tecnico', 'other@x.com'), 'Soporte Técnico');
  assert.equal(resolveAdminRoleLabel(undefined, 'dionisiomonteroera@gmail.com'), 'Soporte Técnico');
  assert.equal(resolveAdminRoleLabel('admin', 'maria@maderacolors.co'), 'Administrador');
});

test('validateNewAdminInput validates email, name, and prevents duplicates with Soporte Técnico or active admins', () => {
  const bootstrapAdminEmail = 'dionisiomonteroera@gmail.com';
  const resBootstrap = validateNewAdminInput({
    displayName: 'Dionisio',
    email: 'DIONISIOMONTEROERA@GMAIL.COM',
    bootstrapAdminEmail,
    existingInvites: [],
    existingAdmins: [],
  });
  assert.equal(resBootstrap.ok, false);

  const resDuplicateInvite = validateNewAdminInput({
    displayName: 'Ana López',
    email: 'ana@maderacolors.co',
    bootstrapAdminEmail,
    existingInvites: [
      {
        id: 'adm-inv-1',
        email: 'ana@maderacolors.co',
        displayName: 'Ana López',
        adminRole: 'admin',
        status: 'Pendiente',
        invitedByEmail: bootstrapAdminEmail,
        createdAtLabel: '09 dic 2026',
      },
    ],
    existingAdmins: [],
  });
  assert.equal(resDuplicateInvite.ok, false);

  const resRevokedCanReadd = validateNewAdminInput({
    displayName: 'Ana López',
    email: 'ana@maderacolors.co',
    bootstrapAdminEmail,
    existingInvites: [
      {
        id: 'adm-inv-1',
        email: 'ana@maderacolors.co',
        displayName: 'Ana López',
        adminRole: 'admin',
        status: 'Revocado',
        invitedByEmail: bootstrapAdminEmail,
        createdAtLabel: '09 dic 2026',
      },
    ],
    existingAdmins: [],
  });
  assert.deepEqual(resRevokedCanReadd, {
    ok: true,
    cleanName: 'Ana López',
    emailLower: 'ana@maderacolors.co',
  });
});

test('buildAdminInviteUrl constructs clean encoded URL', () => {
  const url = buildAdminInviteUrl('https://mc-control-zeta.vercel.app/', 'adm-inv-123', 'Admin@Example.com');
  assert.equal(
    url,
    'https://mc-control-zeta.vercel.app/?adminInvite=adm-inv-123&email=admin%40example.com'
  );
});
