import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import DashboardLayout from './components/dashboard/DashboardLayout.jsx';
import Loader from './components/common/Loader.jsx';
import InitialLoading from './components/common/InitialLoading.jsx';
import DesktopModePrompt from './components/common/DesktopModePrompt.jsx';
import { DashboardNotificationProvider } from './context/DashboardNotificationContext.jsx';
import LandingPage from './pages/LandingPage.jsx';
import DashboardOverview from './pages/DashboardOverview.jsx';
import RepositoryList from './pages/RepositoryList.jsx';
import SavedRepositories from './pages/SavedRepositories.jsx';
import Settings from './pages/Settings.jsx';
import SignIn from './pages/SignIn.jsx';
import SignUp from './pages/SignUp.jsx';
import RepositoryOverview from './pages/RepositoryOverview.jsx';
import RepositoryArchitecture from './pages/RepositoryArchitecture.jsx';
import RepositoryTechnologyStack from './pages/RepositoryTechnologyStack.jsx';
import RepositoryComparison from './pages/RepositoryComparison.jsx';
import AnalysisHistory from './pages/AnalysisHistory.jsx';
import AnalysisHistoryDetails from './pages/AnalysisHistoryDetails.jsx';
import DependencyAnalysis from './pages/DependencyAnalysis.jsx';
import RepositoryHealthScore from './pages/RepositoryHealthScore.jsx';
import { ProtectedRoutes, PublicOnlyRoutes } from './components/auth/AuthRoutes.jsx';

const RepositoryAssistant = lazy(() => import('./pages/RepositoryAssistant.jsx'));

export default function App() {
  return (
    <>
      <InitialLoading />
      <DesktopModePrompt />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<PublicOnlyRoutes />}>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
        </Route>
        <Route element={<ProtectedRoutes />}>
          <Route
            path="/dashboard"
            element={(
              <DashboardNotificationProvider>
                <DashboardLayout />
              </DashboardNotificationProvider>
            )}
          >
            <Route index element={<DashboardOverview />} />
            <Route path="repositories" element={<RepositoryList />} />
            <Route path="repositories/:owner/:repo" element={<RepositoryOverview />} />
            <Route path="repositories/:owner/:repo/architecture" element={<RepositoryArchitecture />} />
            <Route path="repositories/:owner/:repo/technology" element={<RepositoryTechnologyStack />} />
            <Route path="repositories/:owner/:repo/health-score" element={<RepositoryHealthScore />} />
            <Route path="repositories/:owner/:repo/dependencies" element={<DependencyAnalysis />} />
            <Route
              path="repositories/:owner/:repo/ai-assistant"
              element={(
                <Suspense fallback={<div className="analysis-page-state"><Loader label="Loading AI assistant" /></div>}>
                  <RepositoryAssistant />
                </Suspense>
              )}
            />
            <Route path="saved" element={<SavedRepositories />} />
            <Route path="history" element={<AnalysisHistory />} />
            <Route path="history/:id" element={<AnalysisHistoryDetails />} />
            <Route path="settings" element={<Settings />} />
            <Route path="compare" element={<RepositoryComparison />} />
          </Route>
        </Route>
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </>
  );
}
