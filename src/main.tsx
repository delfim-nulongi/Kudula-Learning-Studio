import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const EXTENSION_ORIGIN_RE = /(?:chrome|moz|safari-web|safari)-extension:\/\//i;
const EXTENSION_MESSAGE_RE = /Window message\s+"chrome:\s+call method"\s+timed out/i;

function isThirdPartyExtensionError(
  source?: string | null,
  stack?: string | null,
  message?: string | null,
): boolean {
  return Boolean(
    (source && EXTENSION_ORIGIN_RE.test(source)) ||
      (stack && EXTENSION_ORIGIN_RE.test(stack)) ||
      (message && EXTENSION_MESSAGE_RE.test(message)),
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (event) => {
      const stack =
        event.error && typeof event.error === 'object' && 'stack' in event.error
          ? String((event.error as { stack?: unknown }).stack ?? '')
          : null;
      if (isThirdPartyExtensionError(event.filename, stack, event.message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  window.addEventListener(
    'unhandledrejection',
    (event) => {
      const reason = event.reason;
      const stack =
        reason && typeof reason === 'object' && 'stack' in reason
          ? String((reason as { stack?: unknown }).stack ?? '')
          : typeof reason === 'string'
            ? reason
            : null;
      const message =
        reason && typeof reason === 'object' && 'message' in reason
          ? String((reason as { message?: unknown }).message ?? '')
          : typeof reason === 'string'
            ? reason
            : null;
      if (isThirdPartyExtensionError(null, stack, message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

createRoot(document.getElementById('root')!).render(<App />);
