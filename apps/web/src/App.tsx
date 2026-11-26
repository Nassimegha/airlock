import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { SessionProvider } from './lib/session';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Workspace from './pages/Workspace';
import Team from './pages/Team';
import Audit from './pages/Audit';
import Verify from './pages/Verify';

const DebugPage = lazy(() => import('./pages/DebugPage'));

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<Layout />}>
          <Route path="/app" element={<Workspace />} />
          <Route path="/team" element={<Team />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/verify" element={<Verify />} />
          <Route
            path="/debug"
            element={
              <Suspense fallback={null}>
                <DebugPage />
              </Suspense>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionProvider>
  );
}
