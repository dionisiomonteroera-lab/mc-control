import React, { useEffect, useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import {
  ALL_INSTALL_PLATFORMS,
  getInstallInstructions,
  InstallPlatform,
} from '../utils/pwaInstall';
import { BrandLogo } from './BrandLogo';

interface PWAInstallButtonProps {
  variant?: 'outline' | 'sidebar' | 'compact' | 'menu';
  label?: string;
  onOpenModal?: () => void;
}

export function PWAInstallButton({
  variant = 'outline',
  label = 'Instalar aplicación',
  onOpenModal,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, detectedPlatform, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<InstallPlatform>(detectedPlatform);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    setSelectedPlatform(detectedPlatform);
  }, [detectedPlatform]);

  if (isInstalled) {
    return null;
  }

  const openGuideModal = () => {
    onOpenModal?.();
    setSelectedPlatform(detectedPlatform);
    setModalOpen(true);
  };

  const handleNativeInstall = async () => {
    if (!isInstallable || installing) return;
    setInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        setModalOpen(false);
      }
    } finally {
      setInstalling(false);
    }
  };

  const guide = getInstallInstructions(selectedPlatform);

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded border border-light-primary/35 bg-light-surface-container-low text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors duration-150'
      : variant === 'menu'
      ? 'w-full text-left px-4 py-2.5 flex items-center gap-2 text-body-md text-light-primary hover:bg-light-surface-container-low border-t border-light-outline-variant'
      : variant === 'compact'
      ? 'inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md border border-light-primary/40 bg-light-surface-container-lowest text-light-primary font-body text-label-sm hover:bg-light-surface-container-low shrink-0'
      : 'w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded-md border border-light-primary/45 bg-light-surface-container-lowest text-light-primary font-body text-label-md hover:bg-light-surface-container-low transition-colors';

  return (
    <>
      <button type="button" onClick={openGuideModal} className={buttonClass}>
        <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
          install_mobile
        </span>
        <span className="whitespace-nowrap">
          {variant === 'compact' ? 'Instalar' : label}
        </span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/55 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <BrandLogo className="w-11 h-11 rounded-md" />
                <div className="min-w-0">
                  <h2
                    id="pwa-install-title"
                    className="font-headline text-headline-md text-light-on-surface"
                  >
                    Instalar Maderacolor&apos;s
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Elige tu dispositivo para ver cómo instalar la aplicación.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar guía de instalación"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            {/* Platform Tabs: PC / Android / iPhone */}
            <div
              role="tablist"
              aria-label="Selecciona tu dispositivo"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant"
            >
              {ALL_INSTALL_PLATFORMS.map((platId) => {
                const info = getInstallInstructions(platId);
                const active = selectedPlatform === platId;
                const isDetected = detectedPlatform === platId;
                return (
                  <button
                    key={platId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPlatform(platId)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded font-body text-label-md transition-colors min-w-0 ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                      {info.icon}
                    </span>
                    <span className="truncate">{info.tabLabel}</span>
                    {isDetected && (
                      <span
                        className={`hidden sm:inline text-label-sm ${
                          active ? 'text-light-on-primary-container' : 'text-light-primary'
                        }`}
                      >
                        • Tu equipo
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Direct Install CTA when native browser prompt is available on PC/Android */}
            {isInstallable && guide.supportsNativePrompt && (
              <div className="rounded-md bg-light-primary/8 border border-light-primary/35 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <p className="font-body text-label-lg text-light-primary">
                    Instalación directa disponible
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Tu navegador permite instalar Maderacolor&apos;s en un solo clic.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleNativeInstall}
                  className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 min-h-[42px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    download
                  </span>
                  <span>{installing ? 'Instalando...' : 'Instalar ahora'}</span>
                </button>
              </div>
            )}

            {/* Platform Step-by-Step Guide */}
            <section
              aria-label={guide.heading}
              className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-xs border-b border-light-outline-variant">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-light-primary text-title-lg shrink-0" aria-hidden="true">
                    {guide.icon}
                  </span>
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    {guide.heading}
                  </h3>
                </div>
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  {guide.browserLabel}
                </span>
              </div>

              <ol className="flex flex-col gap-gutter-sm">
                {guide.steps.map((step, idx) => (
                  <li
                    key={step.title}
                    className="rounded bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex items-start gap-gutter-sm"
                  >
                    <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary font-mono text-label-md flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-label-lg text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-light-primary text-title-md shrink-0" aria-hidden="true">
                          {step.icon}
                        </span>
                        <span>{step.title}</span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <p className="font-body text-body-sm text-light-on-surface-variant pt-1">
                {guide.tip}
              </p>
            </section>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-full sm:w-auto px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 inline-flex items-center gap-2 rounded-md bg-light-secondary text-light-on-secondary px-3 py-2 font-body text-label-md shadow-md"
    >
      <span className="h-2 w-2 rounded-full bg-light-on-secondary animate-pulse shrink-0" />
      <span>Sin conexión a internet — mostrando datos guardados</span>
    </div>
  );
}
