import { useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.PROD ? window.location.origin : 'http://127.0.0.1:3001');

/**
 * Subscribes to the server's SSE stream.
 * onEvent(event) is called whenever the server broadcasts a change.
 * event = { collection: string, action: string, data?: object, id?: string, ... }
 */
export function useSseSync(onEvent) {
  useEffect(() => {
    const es = new EventSource(`${API_BASE}/api/events`);

    es.onmessage = (e) => {
      try {
        onEvent(JSON.parse(e.data));
      } catch {
        // malformed event — ignore
      }
    };

    es.onerror = () => {
      // browser retries automatically per the retry: 3000 directive from server
    };

    return () => es.close();
  }, [onEvent]);
}
