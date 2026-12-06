import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useApprovals } from './api/hooks';
import { Shell, type Section } from './components/Shell';
import { AuthProvider, useAuth } from './lib/auth';
import { Inbox } from './pages/Inbox';
import { Settings } from './pages/Settings';
import { SignIn } from './pages/SignIn';
import { Workspace } from './pages/Workspace';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const Console: React.FC = () => {
  const { actorId, businessId, signOut } = useAuth();
  const [section, setSection] = useState<Section>('workspace');
  const approvals = useApprovals(businessId);
  const waiting = (approvals.data?.approvals ?? []).filter(
    (approval) => approval.status === 'PENDING'
  ).length;

  return (
    <Shell
      section={section}
      onNavigate={setSection}
      approvalCount={waiting}
      businessId={businessId}
      actorId={actorId}
      onSignOut={signOut}
    >
      {section === 'workspace' && (
        <Workspace
          businessId={businessId}
          actorId={actorId}
          onOpenInbox={() => setSection('inbox')}
        />
      )}
      {section === 'inbox' && <Inbox businessId={businessId} />}
      {section === 'settings' && <Settings />}
    </Shell>
  );
};

const AppContent: React.FC = () => {
  const { signedIn } = useAuth();
  return signedIn ? <Console /> : <SignIn />;
};

const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
