import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { ToastProvider } from './components/toast';
import { reportError } from './lib/supabase';
import '@fontsource/anton/400.css';
import './index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } } });

window.addEventListener('error', (e) => { void reportError(e.message, { file: e.filename, line: e.lineno, path: location.pathname }); });
window.addEventListener('unhandledrejection', (e) => { void reportError(String(e.reason?.message ?? e.reason), { path: location.pathname }); });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
