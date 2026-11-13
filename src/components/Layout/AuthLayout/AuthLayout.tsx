import React, { Suspense, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import './AuthLayout.css';
import '../../Pages/Auth/Auth.css';
import { PageLoader } from '../PageTransition';

const AuthLayout: React.FC = () => {
  useEffect(() => {
    document.body.classList.add('auth-layout', 'auth-page-isolated');
    return () => {
      document.body.classList.remove('auth-layout', 'auth-page-isolated');
    };
  }, []);

  return (
    <div className="auth-layout">
      <div className="auth-content">
        <Suspense fallback={<PageLoader variant="auth" />}>
          <div className="page-transition">
            <Outlet />
          </div>
        </Suspense>
      </div>
    </div>
  );
};

export default AuthLayout;
