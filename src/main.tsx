import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          window.setInterval(() => {
            void registration.update().catch(() => {});
          }, 60 * 60 * 1000);
        }
      },
      onRegisterError() {
        // Ignore service worker registration errors in restricted previews
      },
    });
  } catch {
    // Ignore registration issues on unsupported browsers
  }
}

createRoot(document.getElementById('root')!).render(<App />);
