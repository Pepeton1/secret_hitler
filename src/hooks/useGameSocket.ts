import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientWsMessage, ServerWsMessage } from '../shared/types.ts';

interface UseGameSocketOptions {
  attachMessage: ClientWsMessage | null;
  onMessage: (msg: ServerWsMessage) => void;
}

export function useGameSocket({ attachMessage, onMessage }: UseGameSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);
  const attachRef = useRef(attachMessage);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  onMessageRef.current = onMessage;
  attachRef.current = attachMessage;

  const cleanupTimers = () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
  };

  const connect = useCallback(() => {
    if (unmountedRef.current || !attachRef.current) return;

    cleanupTimers();
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      wsRef.current.close();
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current) {
        ws.close();
        return;
      }
      retryCountRef.current = 0;
      setConnected(true);
      setReconnecting(false);

      if (attachRef.current) {
        ws.send(JSON.stringify(attachRef.current));
      }

      pingTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'PING' }));
        }
      }, 15000);
    };

    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as ServerWsMessage;
        onMessageRef.current(parsed);
      } catch {
        // Ignore malformed server payload
      }
    };

    ws.onclose = () => {
      cleanupTimers();
      if (unmountedRef.current) return;
      setConnected(false);
      if (attachRef.current) {
        setReconnecting(true);
        const delay = Math.min(4000, 400 * Math.pow(1.6, retryCountRef.current));
        retryCountRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          connect();
        }, delay);
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    if (attachMessage) {
      connect();
    } else {
      cleanupTimers();
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      setReconnecting(false);
    }
    return () => {
      unmountedRef.current = true;
      cleanupTimers();
      wsRef.current?.close();
    };
  }, [attachMessage ? JSON.stringify(attachMessage) : '', connect]);

  // Auto-reconnect immediately when phone wakes up or network returns
  useEffect(() => {
    const handleWakeOrOnline = () => {
      if (!attachRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        retryCountRef.current = 0;
        connect();
      } else if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'PING' }));
        ws.send(JSON.stringify(attachRef.current));
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleWakeOrOnline();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', handleWakeOrOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', handleWakeOrOnline);
    };
  }, [connect]);

  const send = useCallback((msg: ClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  return { connected, reconnecting, send };
}
