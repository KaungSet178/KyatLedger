import type { Metadata, Viewport } from 'next';
import { Fraunces, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  weight: ['500', '600', '700'],
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-ibm-mono',
  weight: ['400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KyatLedger — Personal Finance & Weekly Spending Ledger',
  description:
    'Mobile-first personal finance tracker in Myanmar Kyats (MMK) with weekly spending caps, category visuals, week-over-week comparisons, and automatic end-of-month archive reports.',
  openGraph: {
    title: 'KyatLedger — Personal Finance & Weekly Spending Ledger',
    description:
      'Track your Myanmar Kyats spending by category, stay under weekly caps, compare weekly reports, and review automatic monthly archive summaries.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KyatLedger — Personal Finance & Weekly Spending Ledger',
    description:
      'Track your Myanmar Kyats spending by category, stay under weekly caps, compare weekly reports, and review automatic monthly archive summaries.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FAF9F6',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${plusJakarta.variable} ${ibmPlexMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#FAF9F6] text-[#18181B] font-sans antialiased selection:bg-[#15803D]/15 selection:text-[#14532D]"
      >
        {children}
      </body>
    </html>
  );
}
