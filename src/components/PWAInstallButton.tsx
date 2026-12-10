import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`inline-flex items-center gap-1.5 rounded-xl bg-[#458997]/20 hover:bg-[#458997]/30 border border-[#458997]/40 text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'min-h-[40px] px-2.5' : 'min-h-[44px] px-3.5'
        }`}
        title="Instalar como aplicación sin barra del navegador"
      >
        <Download className="w-4 h-4 text-[#73C4D4]" />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-xl bg-[#458997]/20 hover:bg-[#458997]/30 border border-[#458997]/40 text-xs font-medium text-[#F4E9D7] transition-colors cursor-pointer whitespace-nowrap ${
            compact ? 'min-h-[40px] px-2.5' : 'min-h-[44px] px-3.5'
          }`}
          title="Ver cómo quitar la barra de Safari en iPhone"
        >
          <Share className="w-3.5 h-3.5 text-[#73C4D4]" />
          <span>Modo App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-5"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[#262320] border border-[#F4E9D7]/20 p-5 space-y-4 shadow-2xl text-left"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl uppercase tracking-wide text-[#F4E9D7]">
                  Abrir sin marco de navegador
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-[#B6AA99] hover:text-[#F4E9D7] cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#E6DAC7] list-decimal pl-4">
                <li>
                  Toca el botón <strong>Compartir</strong> (cuadro con flecha hacia arriba) en Safari.
                </li>
                <li>
                  Baja y selecciona <strong>Agregar a inicio</strong>.
                </li>
                <li>Abre el ícono desde tu pantalla de inicio para jugar a pantalla completa.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#458997] text-sm font-semibold text-[#F4E9D7] cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
