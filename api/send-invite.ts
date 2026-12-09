interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => {
    json: (payload: unknown) => void;
  };
  setHeader: (name: string, value: string) => void;
}

interface InviteEmailPayload {
  to?: string;
  employeeName?: string;
  employeeCode?: string;
  roleTitle?: string;
  inviteUrl?: string;
  invitedByEmail?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, error: 'Método no permitido' });
    return;
  }

  let body: InviteEmailPayload = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as InviteEmailPayload;
    } catch {
      res.status(400).json({ sent: false, error: 'Cuerpo JSON inválido' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as InviteEmailPayload;
  }

  const to = (body.to || '').trim().toLowerCase();
  const employeeName = (body.employeeName || '').trim();
  const employeeCode = (body.employeeCode || '').trim();
  const roleTitle = (body.roleTitle || 'Colaborador').trim();
  const inviteUrl = (body.inviteUrl || '').trim();
  const invitedByEmail = (body.invitedByEmail || 'Administración Maderacolor\'s').trim();

  if (!to || !inviteUrl || !employeeName) {
    res.status(400).json({ sent: false, error: 'Faltan datos obligatorios para enviar la invitación.' });
    return;
  }

  const env =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env || {};
  const resendKey = env.RESEND_API_KEY?.trim();
  const fromEmail = env.RESEND_FROM_EMAIL?.trim() || "Maderacolor's Control <onboarding@resend.dev>";

  if (!resendKey) {
    res.status(200).json({
      sent: false,
      reason: 'missing_api_key',
      message: 'RESEND_API_KEY no configurada; usa el enlace directo o correo manual.',
    });
    return;
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1b221e; background: #f8faf9; border: 1px solid #d9e2dc; border-radius: 10px;">
      <h2 style="margin: 0 0 8px; color: #164e36;">Invitación a Maderacolor's — Control Empresarial</h2>
      <p style="margin: 0 0 16px; color: #445149;">Hola <strong>${escapeHtml(employeeName)}</strong>,</p>
      <p style="margin: 0 0 16px; line-height: 1.5;">
        El administrador (<strong>${escapeHtml(invitedByEmail)}</strong>) te registró como
        <strong>${escapeHtml(roleTitle)}</strong> (${escapeHtml(employeeCode)}) y habilitó tu acceso a la aplicación de asistencia, horarios, informes y comprobantes.
      </p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(inviteUrl)}" style="display: inline-block; padding: 12px 22px; background: #164e36; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600;">
          Activar mi acceso e iniciar sesión
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 13px; color: #5b6960;">
        Al abrir el enlace, inicia sesión con este mismo correo electrónico: <strong>${escapeHtml(to)}</strong>.
      </p>
      <p style="margin: 0; font-size: 12px; color: #6c7a71; word-break: break-all;">
        Enlace directo: ${escapeHtml(inviteUrl)}
      </p>
    </div>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject: `Invitación de acceso a Maderacolor's (${employeeCode})`,
        html,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      res.status(200).json({
        sent: false,
        reason: 'provider_error',
        message: errorText.slice(0, 240),
      });
      return;
    }

    const result = (await response.json()) as { id?: string };
    res.status(200).json({ sent: true, id: result.id || null });
  } catch (err) {
    res.status(200).json({
      sent: false,
      reason: 'network_error',
      message: err instanceof Error ? err.message : 'Error de red enviando correo.',
    });
  }
}
