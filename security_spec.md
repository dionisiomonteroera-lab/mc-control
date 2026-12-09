# Especificación de Seguridad Firestore — Maderacolor's Control Empresarial

## 1. Invariantes de Datos y Acceso
1. **Aislamiento de Administrador y Empleados (Zero Self-Escalation)**:
   - Solo el correo administrador inicial (`dionisiomonteroera@gmail.com` con `email_verified == true`) o cuentas registradas explícitamente en `/admins/{uid}` poseen rol administrador (`isAdmin()`).
   - Un usuario nuevo nunca puede asignarse `role: 'admin'` en `/users/{uid}` ni entrar como empleado sin una invitación vigente en `/invitations/{invitationId}` cuyo `email` coincida con `request.auth.token.email.lower()`.
2. **Aislamiento de PII (`employees`, `payroll`, `users`, `invitations`)**:
   - Ninguna lectura global (`isSignedIn()`) está permitida sobre colecciones con PII.
   - Un empleado verificado únicamente puede consultar su propio documento de `/users/{uid}`, su propio expediente en `/employees` (`emailLower == request.auth.token.email.lower()`), sus propias invitaciones, marcaciones, observaciones, horas extras y liquidación de nómina.
3. **Integridad Temporal y Documentos Inmutables**:
   - `createdAt == request.time` en creación; `createdAt == existing().createdAt` y `updatedAt == request.time` en actualización.
   - `/audit/{auditId}` es solo de inserción (append-only): se prohíben `update` y `delete`.
4. **Bloqueo Terminal de Nómina**:
   - Cuando `/company/config` alcanza `periodStatus == 'Cerrado'`, no se permiten modificaciones no administrativas a filas de `/payroll`.

## 2. "Dirty Dozen" Payloads (Casos bloqueados con `PERMISSION_DENIED`)
1. **Auto-escalamiento a Admin en `/users/{uid}`**: Usuario autenticado no admin intenta crear `/users/{uid}` con `role: 'admin'`.
2. **Ingreso de empleado sin invitación**: Usuario autenticado sin documento válido en `/invitations` intenta crear `/users/{uid}` con `role: 'empleado'`.
3. **Uso de invitación de otro correo**: Usuario `a@empresa.com` intenta aceptar o crear `/users/{uid}` usando la `invitationId` emitida para `b@empresa.com`.
4. **Aceptación de invitación revocada**: Usuario intenta pasar una invitación con `status: 'Revocada'` a `status: 'Aceptada'`.
5. **Lectura de PII ajena (`/employees`)**: Empleado intenta hacer `get` o `list` sin filtrar por su correo verificado sobre `/employees`.
6. **Modificación salarial por empleado**: Empleado intenta actualizar `salaryCop` o `status` en su propio expediente `/employees/{id}`.
7. **Campo fantasma (Shadow Update)**: Cliente envía `isVerified: true` o `adminOverride: true` al actualizar `/employees/{id}` o `/invitations/{id}`.
8. **Falsificación de correo sin verificar**: Token con `email_verified: false` intenta leer o escribir en cualquier colección protegida.
9. **ID poisoning (>128 chars o caracteres inválidos)**: Escritura con ID malicioso `../../admins/evil` o cadena de 1KB.
10. **Inyección de marca de tiempo falsa**: Escritura con `createdAt` distinto de `request.time`.
11. **Mutación o borrado de auditoría**: Cualquier usuario (incluso admin) intenta `update` o `delete` sobre `/audit/{auditId}`.
12. **Auto-aprobación de horas extras**: Empleado intenta crear en `/overtimeRequests` con `status: 'Aprobada'` en vez de `'Pendiente'`.
