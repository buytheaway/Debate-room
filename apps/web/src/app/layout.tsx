import './globals.css';
import type { Metadata } from 'next';
import { Fraunces, IBM_Plex_Sans } from 'next/font/google';
import { Toaster } from 'sonner';

const display = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['400', '600', '700']
});

const body = IBM_Plex_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['300', '400', '500', '600']
});

export const metadata: Metadata = {
  title: 'Debate Room',
  description: 'Multi-LLM debate rooms with real-time streaming.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <div className="app-shell">
          <header className="mb-10 flex flex-col gap-3">
            <p className="text-sm uppercase tracking-[0.4em] text-[#6b6b72]">
              Debate Room
            </p>
            <h1 className="text-4xl text-ink">Live multi-model debates with shared memory.</h1>
          </header>
          {children}
        </div>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
