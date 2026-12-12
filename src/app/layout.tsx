'use client';

import { useEffect } from 'react';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import ToastContainer from '@/components/ui/ToastContainer';

function useStaleDeploymentReload() {
  useEffect(() => {
    function handleRejection(e: PromiseRejectionEvent) {
      const msg = e.reason instanceof Error ? e.reason.message : String(e.reason ?? '');
      if (msg.includes('Failed to find Server Action')) {
        window.location.reload();
      }
    }
    window.addEventListener('unhandledrejection', handleRejection);
    return () => window.removeEventListener('unhandledrejection', handleRejection);
  }, []);
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  useStaleDeploymentReload();

  return (
    <html lang="ja" className="h-full antialiased">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500;700&display=swap"
          rel="stylesheet"
        />
        <title>Love-All 予約管理システム</title>
        <meta name="description" content="Love-All のレッスン予約管理システム" />
      </head>
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <ToastProvider>
            {children}
            <ToastContainer />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
