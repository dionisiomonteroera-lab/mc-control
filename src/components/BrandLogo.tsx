import React, { useState } from 'react';
import { LOGO_URL } from '../data/seedData';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-10 h-10 rounded' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} bg-light-primary text-light-on-primary border border-light-outline-variant flex items-center justify-center shrink-0 font-headline font-bold select-none`}
        aria-label="Logo Maderacolor's carpintería"
      >
        MC
      </div>
    );
  }

  return (
    <img
      src={LOGO_URL}
      alt="Logo Maderacolor's carpintería"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover border border-light-outline-variant shrink-0 bg-light-surface-container-low`}
    />
  );
}
