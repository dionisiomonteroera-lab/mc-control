# Maderacolor's — Control Empresarial

Aplicación web de control de asistencia (QR taller y PIN exterior), gestión integral de expedientes, configuración de jornadas y tarifas globales de horas extras, informes semanales, liquidación de nómina y acceso con invitaciones por correo sobre **Firebase Auth + Cloud Firestore**.

## Despliegue en Vercel

El proyecto está configurado para desplegarse en Vercel con **Vite + React + TypeScript** (`vercel.json` y `.vercelignore`) y función serverless `/api/send-invite.ts` para envío automático de correos de invitación.

### 1. Subir a Vercel
1. Sube este repositorio a GitHub e impórtalo en [Vercel](https://vercel.com/new).
2. Verifica la configuración detectada:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. *(Opcional — para envío automático de invitaciones por correo)* En **Project Settings → Environment Variables**, agrega:
   - `RESEND_API_KEY`: tu clave gratuita de [Resend](https://resend.com).
   - `RESEND_FROM_EMAIL`: remitente verificado (o usa `onboarding@resend.dev` en pruebas).
   - *(Si no agregas `RESEND_API_KEY`, la app igual genera el enlace único de invitación, soporta vínculo directo de Firebase si está activo y abre el correo prellenado `mailto:`.)*
4. Haz clic en **Deploy**.

### 2. Autorizar tu dominio de Vercel en Firebase Authentication
1. Abre [Firebase Console](https://console.firebase.google.com/project/refined-era-svc14/authentication/settings).
2. En **Authentication → Configuración → Dominios autorizados** (*Authorized domains*), haz clic en **Agregar dominio** y agrega `mc-control-zeta.vercel.app`.
3. *(Opcional)* Si deseas que los empleados y el administrador también puedan entrar con enlace mágico sin cuenta Google, activa **Correo electrónico y contraseña → Vínculo de correo electrónico (acceso sin contraseña)** en **Método de acceso**.

## Scripts disponibles
- `npm run dev` — Inicia el servidor local en el puerto `3000`.
- `npm run build` — Genera el paquete de producción en `dist/`.
- `npm run preview` — Previsualiza el build de producción localmente.
- `npm run lint` — Ejecuta verificación estricta de tipos TypeScript (`tsc --noEmit`).
