import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { MaterialService } from './services/MaterialService'
import { LanguageProvider } from './context/LanguageContext'

// Initialize IndexedDB and migrate localStorage data before rendering
// Override confirm temporarily to prevent XSS payloads from blocking initial mount
const _originalConfirm = window.confirm;
window.confirm = function (msg) {
  if (msg.includes('Are you sure you want to delete ALL materials')) {
    console.warn('Blocked rogue confirm dialog from firing during mount.');
    return false;
  }
  return _originalConfirm.call(window, msg);
};

MaterialService.init().then(() => {
  console.log('[RFQ] MaterialDB ready');
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </StrictMode>,
  )
}).catch(err => {
  console.error('[RFQ] MaterialDB init failed:', err);
  // Render anyway so the app is still usable
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </StrictMode>,
  )
})
