import React, { useEffect, useState } from 'react';
import { BOOTSTRAP_ADMIN_EMAIL } from '../firebase';
import { useAppStore } from '../store/appStore';
import { UserRole } from '../types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallModal';

export function LoginScreen() {
  const { signInWithGoogle, sendMagicEmailLink, authError, clearAuthError } = useAppStore();
  const [role, setRole] = useState<UserRole>('empleado');
  const [email, setEmail] = useState('');
  const [invitedEmailHint, setInvitedEmailHint] = useState<string | null>(null);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingLink, setLoadingLink] = useState(false);
  const [localError, setLocalError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteEmail = params.get('email');
    const inviteId = params.get('invite');
    const adminInviteId = params.get('adminInvite');
    if (adminInviteId) {
      setRole('admin');
      if (inviteEmail) {
        setEmail(inviteEmail);
        setInvitedEmailHint(inviteEmail);
      }
    } else if (inviteEmail || inviteId) {
      setRole('empleado');
      if (inviteEmail) {
        setEmail(inviteEmail);
        setInvitedEmailHint(inviteEmail);
      }
    }
  }, []);

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setLocalError('');
    setInfoMessage('');
    clearAuthError();
    if (nextRole === 'empleado' && email === BOOTSTRAP_ADMIN_EMAIL) {
      setEmail(invitedEmailHint || '');
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError('');
    setInfoMessage('');
    clearAuthError();
    setLoadingGoogle(true);
    const res = await signInWithGoogle(role);
    setLoadingGoogle(false);
    if (!res.ok && res.error) {
      setLocalError(res.error);
    }
  };

  const handleEmailLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setInfoMessage('');
    clearAuthError();
    setLoadingLink(true);
    const res = await sendMagicEmailLink(email, role);
    setLoadingLink(false);
    if (!res.ok) {
      setLocalError(res.error || 'No se pudo enviar el enlace de acceso.');
    } else if (res.info) {
      setInfoMessage(res.info);
    }
  };

  const displayError = authError || localError;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-page-margin bg-light-surface">
      <main className="w-full max-w-md flex flex-col gap-gutter-lg">
        {/* Brand Identity */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <BrandLogo className="w-20 h-20 rounded-md" />
          <div>
            <h1 className="font-headline text-headline-lg-mobile text-light-primary font-semibold">
              Maderacolor&apos;s
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Control Empresarial • Asistencia y Nómina
            </p>
          </div>
        </header>

        {invitedEmailHint && (
          <div className="rounded-md bg-light-surface-container-low border border-light-primary/40 p-gutter-md flex items-start gap-gutter-sm">
            <span className="material-symbols-outlined text-light-primary text-title-md shrink-0 mt-0.5">
              mark_email_read
            </span>
            <div className="text-body-sm text-light-on-surface">
              <p className="font-body text-label-md text-light-primary">
                {role === 'admin'
                  ? 'Autorización de administrador detectada'
                  : 'Invitación de acceso detectada'}
              </p>
              <p className="text-light-on-surface-variant mt-0.5">
                Inicia sesión con el correo <span className="font-mono">{invitedEmailHint}</span> para activar tu acceso{role === 'admin' ? ' administrativo' : ' de empleado'}.
              </p>
            </div>
          </div>
        )}

        {/* Auth Card */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          {/* Role Selector */}
          <div
            className="grid grid-cols-2 gap-gutter-xs p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant"
            role="tablist"
            aria-label="Tipo de cuenta"
          >
            <button
              type="button"
              role="tab"
              aria-selected={role === 'empleado'}
              onClick={() => handleRoleSwitch('empleado')}
              className={`py-2 px-3 rounded font-body text-label-md text-center transition-colors duration-150 ${
                role === 'empleado'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Empleado
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'admin'}
              onClick={() => handleRoleSwitch('admin')}
              className={`py-2 px-3 rounded font-body text-label-md text-center transition-colors duration-150 ${
                role === 'admin'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Administrador
            </button>
          </div>

          <div className="rounded bg-light-surface-container-low p-gutter-sm flex items-start gap-gutter-sm">
            <span
              className="material-symbols-outlined text-light-primary text-title-md shrink-0 mt-0.5"
              aria-hidden="true"
            >
              {role === 'admin' ? 'admin_panel_settings' : 'mail_lock'}
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              {role === 'admin'
                ? 'Acceso exclusivo para Soporte Técnico y administradores autorizados.'
                : 'Solo pueden ingresar empleados registrados por el administrador que hayan recibido su invitación por correo.'}
            </p>
          </div>

          {/* Primary Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loadingGoogle || loadingLink}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:opacity-75"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              login
            </span>
            <span>
              {loadingGoogle
                ? 'Validando cuenta...'
                : role === 'admin'
                ? 'Entrar como Administrador con Google'
                : 'Entrar como Empleado con Google'}
            </span>
          </button>

          <div className="flex items-center gap-gutter-sm">
            <div className="h-px flex-1 bg-light-outline-variant" />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              o mediante enlace al correo
            </span>
            <div className="h-px flex-1 bg-light-outline-variant" />
          </div>

          {/* Email Link Login Form */}
          <form onSubmit={handleEmailLinkSubmit} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                {role === 'admin' ? 'Correo electrónico del administrador' : 'Correo electrónico invitado'}
              </span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    role === 'admin' ? BOOTSTRAP_ADMIN_EMAIL : 'correo.empleado@gmail.com'
                  }
                  className="w-full min-h-[44px] pl-10 pr-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loadingLink || loadingGoogle}
              className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded-md border border-light-outline text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low disabled:opacity-75"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                send
              </span>
              <span>
                {loadingLink ? 'Enviando enlace...' : 'Enviar enlace de acceso al correo'}
              </span>
            </button>
          </form>

          {displayError && (
            <p className="font-body text-body-sm text-light-error bg-light-error-container px-3 py-2.5 rounded">
              {displayError}
            </p>
          )}

          {infoMessage && (
            <p className="font-body text-body-sm text-success bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 rounded">
              {infoMessage}
            </p>
          )}
        </article>

        <div className="flex flex-col gap-gutter-sm">
          <PWAInstallButton variant="outline" label="Instalar aplicación (PC / Android / iPhone)" />
        </div>

        <footer className="text-center flex flex-col gap-1">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Zona horaria oficial: America/Bogota • Autenticación Firebase
          </p>
        </footer>
      </main>
    </div>
  );
}
