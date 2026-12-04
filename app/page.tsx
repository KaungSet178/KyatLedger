import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LedgerProvider } from '@/components/LedgerProvider';
import { AppShell } from '@/components/AppShell';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <LedgerProvider>
        <AppShell />
      </LedgerProvider>
    </ErrorBoundary>
  );
}
