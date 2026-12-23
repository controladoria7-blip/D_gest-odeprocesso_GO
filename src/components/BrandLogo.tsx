import { useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  variant?: 'full' | 'emblem';
  className?: string;
}

const FULL_LOGO_SRC = '/assets/aistudio/Imagem1_fe434535.png';
const EMBLEM_LOGO_SRC = '/assets/aistudio/geraldo_oliveira_logo_fd939443.jpg';

export function BrandLogo({ compact = false, variant = 'full', className = '' }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  if (compact || variant === 'emblem') {
    if (imgError) {
      return (
        <div
          className={`w-9 h-9 rounded-lg bg-[#EBF4EE] border border-[#D5E4DA] flex items-center justify-center text-xs font-bold text-[#346A47] select-none shrink-0 ${className}`}
        >
          GO
        </div>
      );
    }
    return (
      <img
        src={EMBLEM_LOGO_SRC}
        alt="Emblema Grupo Geraldo Oliveira"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`w-9 h-9 rounded-lg object-contain bg-[#E6F0E6] border border-[#D5E4DA] shrink-0 select-none ${className}`}
      />
    );
  }

  if (imgError) {
    return (
      <div className={`select-none ${className}`}>
        <div className="text-[14px] font-bold leading-tight text-[#346A47]">
          Grupo Geraldo Oliveira
        </div>
        <div className="text-[11px] font-medium leading-tight text-[#5F7366]">
          Administração e Negócios
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center select-none ${className}`}>
      <img
        src={FULL_LOGO_SRC}
        alt="Grupo Geraldo Oliveira — Administração e Negócios"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full max-w-[190px] h-auto max-h-[88px] object-contain"
      />
    </div>
  );
}
