import { Wifi, WifiOff } from 'lucide-react';

interface ConnectionIndicatorProps {
  connected: boolean;
  reconnecting: boolean;
}

export function ConnectionIndicator({ connected, reconnecting }: ConnectionIndicatorProps) {
  return (
    <div
      className="flex items-center gap-1.5 text-xs font-medium text-[#B6AA99] select-none"
      title={connected ? 'Conexión en tiempo real activa' : 'Reconectando con la mesa'}
    >
      {connected ? (
        <>
          <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline whitespace-nowrap">En línea</span>
        </>
      ) : (
        <>
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          <span className="whitespace-nowrap text-amber-300">
            {reconnecting ? 'Reconectando...' : 'Sin conexión'}
          </span>
        </>
      )}
    </div>
  );
}
