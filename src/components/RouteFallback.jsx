/**
 * Unknown routes.
 * @module components/RouteFallback
 */
import { Navigate, useLocation } from 'react-router-dom';
import CloverLoading from './CloverLoading';
import NotFound from '../pages/NotFound';

/**
 * Not found page. OAuth token paths redirect home.
 * @param {Object} props `loading`.
 * @function RouteFallback
 * @memberof module:components/RouteFallback~
 */
export default function RouteFallback({ loading }) {
  const { pathname } = useLocation();
  if (loading) return <CloverLoading label="Loading Clover…" />;
  if (/^\/(?:access_token|error_description|refresh_token)=/.test(pathname)) {
    return <Navigate to="/" replace />;
  }
  return <NotFound />;
}