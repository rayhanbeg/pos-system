import { Navigate, useLocation } from 'react-router-dom';
import { useGetSessionQuery } from '../../app/services/api.js';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';

export function AuthGate({ children }) {
  const location = useLocation();
  const { data, isLoading, isError, error, refetch } = useGetSessionQuery();
  if (isLoading) return <LoadingState label="Checking your session…" />;
  if (isError && error?.status !== 401) return <ErrorState message="Could not connect to the POS server. Check that it is running, then retry." onRetry={refetch} />;
  if (!data?.user) return <Navigate to="/login" replace />;
  if (data.user.mustChangePassword && location.pathname !== '/account') return <Navigate to="/account" replace />;
  return children;
}
