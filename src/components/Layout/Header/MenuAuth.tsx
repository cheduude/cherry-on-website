// src/components/Layout/Header/MenuAuth.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { MENU_CONFIG } from '../../../constants/menu';
import ProfilePanel, { type ProfilePanelHandle } from './ProfilePanel';
import styles from './MenuAuth.module.css';
import type { MenuAuthProps, MenuItem } from '../../../types';
import { LogIn } from 'lucide-react';
import { ResolvedAvatar } from '../../ui/ResolvedAvatar';

const MenuAuth: React.FC<MenuAuthProps> = ({ isMobile }) => {
  const { isAuthenticated, user, logout } = useAuth();
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<ProfilePanelHandle>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar]);

  const getFilteredMenuItems = (): MenuItem[] => {
    if (!isAuthenticated || !user) return [];
    return MENU_CONFIG.filter((item) => {
      if (item.id === 'logout') return false;
      if (item.roles?.length) {
        return item.roles.includes(user.role || 'user');
      }
      if (item.adminOnly) {
        return user.role === 'admin';
      }
      return true;
    }).map((item) => ({
      id: item.id,
      label: item.label,
      path: item.path,
      icon: item.icon,
      adminOnly: item.adminOnly,
      roles: item.roles,
    }));
  };

  const handleLogout = () => {
    logout();
  };

  const togglePanel = () => {
    if (isPanelOpen) {
      panelRef.current?.requestClose();
    } else {
      setIsPanelOpen(true);
    }
  };

  const renderAvatar = () => {
    if (!user) return null;

    const alt = user.displayName || user.name || user.username || 'User';

    if (avatarError) {
      return (
        <div className={`${styles.avatar} ${styles.avatarFallback}`}>
          {user.displayName?.[0] || user.name?.[0] || user.username?.[0] || 'U'}
        </div>
      );
    }

    return (
      <ResolvedAvatar
        avatar={user.avatar}
        alt={alt}
        className={styles.avatar}
        onError={() => setAvatarError(true)}
      />
    );
  };

  const panel = (
    <ProfilePanel
      ref={panelRef}
      isOpen={isPanelOpen}
      onClose={() => setIsPanelOpen(false)}
      anchorRef={avatarButtonRef}
      user={user}
      menuItems={getFilteredMenuItems()}
      onLogout={handleLogout}
    />
  );

  if (isMobile) {
    if (isAuthenticated && user) {
      return (
        <div className={styles.navigation}>
          <button
            ref={avatarButtonRef}
            onClick={togglePanel}
            className={styles.mobileAvatarButton}
            aria-label="Открыть профиль"
            aria-expanded={isPanelOpen}
          >
            {renderAvatar()}
          </button>
          {panel}
        </div>
      );
    }
    return (
      <div className={styles.navigation}>
        <Link to="/auth" className={styles.mobileLoginButton} aria-label="Войти">
          <LogIn size={18} strokeWidth={1.7} className={styles.mobileLoginIcon} />
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.navigation}>
      {isAuthenticated && user ? (
        <>
          <button
            ref={avatarButtonRef}
            className={styles.loginButton}
            onClick={togglePanel}
            aria-label="Открыть профиль"
            aria-expanded={isPanelOpen}
          >
            {renderAvatar()}
          </button>
          {panel}
        </>
      ) : (
        <Link to="/auth" className={styles.loginButton} aria-label="Войти">
          <LogIn size={18} strokeWidth={1.7} className={styles.loginIcon} />
        </Link>
      )}
    </div>
  );
};

export default MenuAuth;
