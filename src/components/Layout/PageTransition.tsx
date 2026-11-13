import React, { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

const LOADER_DELAY_MS = 200;

const PageLoader: React.FC<{ variant?: 'page' | 'auth' }> = ({ variant = 'page' }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), LOADER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`page-loader${variant === 'auth' ? ' page-loader--auth' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="page-loader__spinner" aria-hidden="true" />
      <span className="visually-hidden">Загрузка</span>
    </div>
  );
};

/** Keeps chrome mounted while lazy pages load and fades content on route change. */
const PageTransition: React.FC = () => {
  const location = useLocation();

  return (
    <Suspense fallback={<PageLoader />}>
      <div key={location.pathname} className="page-transition">
        <Outlet />
      </div>
    </Suspense>
  );
};

export default PageTransition;
export { PageLoader };
