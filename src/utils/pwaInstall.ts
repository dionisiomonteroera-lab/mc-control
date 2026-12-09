export type InstallPlatform = 'pc' | 'android' | 'iphone';

export interface InstallPlatformGuide {
  id: InstallPlatform;
  tabLabel: string;
  heading: string;
  browserLabel: string;
  icon: string;
  supportsNativePrompt: boolean;
  steps: {
    title: string;
    detail: string;
    icon: string;
  }[];
  tip: string;
}

export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0
): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();

  // iPhone / iPad / iPod (including iPadOS reporting as Macintosh with touch points)
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'iphone';
  }
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return 'iphone';
  }

  if (/android/.test(ua)) {
    return 'android';
  }

  return 'pc';
}

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone = false
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone);
}

const PLATFORM_GUIDES: Record<InstallPlatform, InstallPlatformGuide> = {
  pc: {
    id: 'pc',
    tabLabel: 'PC',
    heading: 'Instalar en PC (Windows o Mac)',
    browserLabel: 'Google Chrome o Microsoft Edge',
    icon: 'computer',
    supportsNativePrompt: true,
    steps: [
      {
        title: 'Instalación directa (si aparece el botón)',
        detail:
          'Pulsa "Instalar ahora" en esta ventana y confirma "Instalar" en el aviso del navegador.',
        icon: 'download_for_offline',
      },
      {
        title: 'O desde la barra de direcciones',
        detail:
          'Haz clic en el icono de instalar (pantalla con flecha o signo +) al lado derecho de la barra de direcciones.',
        icon: 'install_desktop',
      },
      {
        title: 'Acceso directo en tu equipo',
        detail:
          'La app se abrirá en ventana independiente sin barra de navegador y quedará en tu menú de inicio o escritorio.',
        icon: 'desktop_windows',
      },
    ],
    tip: 'Si usas Firefox en PC, abre este enlace en Chrome o Edge para instalarla como aplicación.',
  },
  android: {
    id: 'android',
    tabLabel: 'Android',
    heading: 'Instalar en Android',
    browserLabel: 'Google Chrome o navegador compatible',
    icon: 'android',
    supportsNativePrompt: true,
    steps: [
      {
        title: 'Pulsa "Instalar ahora" si aparece disponible',
        detail:
          'Si tu navegador habilita la descarga directa, toca el botón verde de arriba y confirma "Instalar".',
        icon: 'install_mobile',
      },
      {
        title: 'O abre el menú de Chrome (⋮)',
        detail:
          'Toca los tres puntos en la esquina superior derecha del navegador.',
        icon: 'more_vert',
      },
      {
        title: 'Selecciona "Instalar aplicación"',
        detail:
          'Elige "Instalar aplicación" o "Agregar a la pantalla principal" y confirma para crear el icono.',
        icon: 'add_to_home_screen',
      },
    ],
    tip: 'Una vez instalada, podrás abrir Maderacolor\'s directamente desde el icono en tu pantalla de inicio.',
  },
  iphone: {
    id: 'iphone',
    tabLabel: 'iPhone',
    heading: 'Instalar en iPhone / iPad',
    browserLabel: 'Navegador Safari (obligatorio en iOS)',
    icon: 'phone_iphone',
    supportsNativePrompt: false,
    steps: [
      {
        title: 'Abre esta página en Safari',
        detail:
          'En iPhone/iPad, la instalación a pantalla de inicio solo funciona desde Safari (no desde otros navegadores).',
        icon: 'explore',
      },
      {
        title: 'Toca el botón Compartir',
        detail:
          'Pulsa el icono del cuadro con una flecha hacia arriba en la barra inferior o superior de Safari.',
        icon: 'ios_share',
      },
      {
        title: 'Elige "Agregar a inicio"',
        detail:
          'Desliza hacia abajo en el menú, toca "Agregar a inicio" y luego pulsa "Agregar" arriba a la derecha.',
        icon: 'add_box',
      },
    ],
    tip: 'Apple no muestra un botón automático de instalación; seguir esos 3 pasos crea el icono oficial en tu iPhone.',
  },
};

export function getInstallInstructions(platform: InstallPlatform): InstallPlatformGuide {
  return PLATFORM_GUIDES[platform];
}

export const ALL_INSTALL_PLATFORMS: InstallPlatform[] = ['pc', 'android', 'iphone'];
