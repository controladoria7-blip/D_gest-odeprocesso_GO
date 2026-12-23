import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl' | 'full';
  children: ReactNode;
  footer?: ReactNode;
  zIndexClass?: string;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  full: 'max-w-[96vw] w-[1400px] h-[90vh]',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
  footer,
  zIndexClass = 'z-50',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-5 bg-[#122017]/50 backdrop-blur-[1px]`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white border border-[#D5E4DA] rounded-xl shadow-xl w-full flex flex-col max-h-[92vh] overflow-hidden ${SIZE_CLASSES[size]}`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E3ECE6] shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#346A47] leading-snug truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#5F7366] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 rounded-lg text-[#5F7366] hover:bg-[#EBF4EE] hover:text-[#346A47] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[#E3ECE6] bg-[#FAFBF9] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
