import { Maximize2, Minimize2 } from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen.ts';

interface FullscreenButtonProps {
  compact?: boolean;
  className?: string;
}

export function FullscreenButton({ compact = false, className = '' }: FullscreenButtonProps) {
  const { canFullscreen, isFullscreen, toggleFullscreen } = useFullscreen();

  if (!canFullscreen) return null;

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleFullscreen}
        className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#E6DAC7] hover:bg-white/5 transition-colors cursor-pointer ${className}`}
        aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#282522] hover:bg-[#35312d] text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap ${className}`}
      aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
      title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
    >
      {isFullscreen ? (
        <>
          <Minimize2 className="w-4 h-4 text-[#D6A84A]" />
          <span className="hidden sm:inline">Salir pantalla</span>
        </>
      ) : (
        <>
          <Maximize2 className="w-4 h-4 text-[#D6A84A]" />
          <span className="hidden sm:inline">Pantalla completa</span>
        </>
      )}
    </button>
  );
}
