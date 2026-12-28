import React, { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

const LOADER_DELAY_MS = 200;
/** Дольше самого длинного входного сдвига (карточки до 1 с), затем слой снимается. */
const ICON_LAYER_MS = 1100;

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
  const [entering, setEntering] = useState(true);

  useLayoutEffect(() => {
    setEntering(true);
    const timer = window.setTimeout(() => setEntering(false), ICON_LAYER_MS);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  return (
    <Suspense fallback={<PageLoader />}>
      <div
        key={location.pathname}
        className={entering ? 'page-transition is-entering' : 'page-transition'}
      >
        <Outlet />
      </div>
    </Suspense>
  );
};

export default PageTransition;
export { PageLoader };
