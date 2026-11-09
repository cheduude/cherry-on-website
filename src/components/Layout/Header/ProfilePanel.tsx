// src/components/Layout/Header/ProfilePanel.tsx
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './ProfilePanel.module.css';
import { isDefaultAvatar } from '../../../constants/auth';
import { ResolvedAvatar } from '../../ui/ResolvedAvatar';
import {
  X,
  LogOut,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  User,
  Home,
  Wrench,
  Star,
  Phone,
  Mail,
  Send,
} from 'lucide-react';
import { lockBodyScroll, unlockBodyScroll } from '../../../lib/bodyScrollLock';

const SUPPORT_BOT_URL = 'https://t.me/main_cherryon_bot';
const SUPPORT_EMAIL = 'mainserev@cherryon.art';
const FLY_MS = 420;
const EXPAND_MS = 320;

interface ProfilePanelProps {
  isOpen: boolean;
  onClose: () => void;
  /** Кнопка аватара в хедере — старт FLIP-анимации */
  anchorRef?: React.RefObject<HTMLElement | null>;
  user: {
    avatar?: string;
    displayName?: string;
    name?: string;
    username?: string;
    email?: string;
    phone?: string;
  } | null;
  menuItems: Array<{
    id: string;
    label: string;
    path: string;
    icon?: string;
    adminOnly?: boolean;
  }>;
  onLogout: () => void;
}

type AnimPhase = 'idle' | 'fly' | 'expand' | 'ready';

const ProfilePanel: React.FC<ProfilePanelProps> = ({
  isOpen,
  onClose,
  anchorRef,
  user,
  menuItems,
  onLogout,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const avatarSlotRef = useRef<HTMLDivElement>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'gif' | 'unknown'>('image');
  const [phase, setPhase] = useState<AnimPhase>('idle');
  const [flyStyle, setFlyStyle] = useState<React.CSSProperties | null>(null);

  useEffect(() => {
    if (user?.avatar) {
      const url = user.avatar.toLowerCase();
      if (url.endsWith('.gif') || url.includes('.gif?')) {
        setMediaType('gif');
      } else if (
        url.endsWith('.mp4') ||
        url.endsWith('.webm') ||
        url.endsWith('.ogg') ||
        url.includes('.mp4?') ||
        url.includes('.webm?') ||
        url.includes('.ogg?')
      ) {
        setMediaType('video');
      } else {
        setMediaType('image');
      }
    }
  }, [user?.avatar]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isOpen && panelRef.current && !panelRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  // FLIP: аватар летит в слот → меню раскрывается от аватара
  useLayoutEffect(() => {
    if (!isOpen || !user) {
      setPhase('idle');
      setFlyStyle(null);
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const panel = panelRef.current;
    const slot = avatarSlotRef.current;
    const anchor = anchorRef?.current;

    if (reduced || !anchor || !slot || !panel) {
      setPhase('ready');
      setFlyStyle(null);
      return;
    }

    // Фиксируем панель на финальной позиции для корректного замера слота
    const prevTransform = panel.style.transform;
    const prevTransition = panel.style.transition;
    const prevClip = panel.style.clipPath;
    panel.style.transition = 'none';
    panel.style.transform = 'translateX(0)';
    panel.style.clipPath = 'none';

    const from = anchor.getBoundingClientRect();
    const to = slot.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const originX = to.left + to.width / 2 - panelRect.left;
    const originY = to.top + to.height / 2 - panelRect.top;
    panel.style.setProperty('--reveal-x', `${originX}px`);
    panel.style.setProperty('--reveal-y', `${originY}px`);

    panel.style.transform = prevTransform;
    panel.style.transition = prevTransition;
    panel.style.clipPath = prevClip;

    setFlyStyle({
      position: 'fixed',
      left: from.left,
      top: from.top,
      width: from.width,
      height: from.height,
      borderRadius: getComputedStyle(anchor).borderRadius || '10px',
      zIndex: 1100,
      margin: 0,
      padding: 0,
      overflow: 'hidden',
      pointerEvents: 'none',
      transition: 'none',
      boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
    });
    setPhase('fly');

    let expandTimer = 0;
    let readyTimer = 0;
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setFlyStyle((prev) =>
          prev
            ? {
                ...prev,
                left: to.left,
                top: to.top,
                width: to.width,
                height: to.height,
                borderRadius: '30px',
                transition:
                  'left 0.42s cubic-bezier(0.32, 0.72, 0, 1), top 0.42s cubic-bezier(0.32, 0.72, 0, 1), width 0.42s cubic-bezier(0.32, 0.72, 0, 1), height 0.42s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.42s ease',
              }
            : prev,
        );
      });
    });

    expandTimer = window.setTimeout(() => {
      setFlyStyle(null);
      setPhase('expand');
      readyTimer = window.setTimeout(() => setPhase('ready'), EXPAND_MS);
    }, FLY_MS);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(expandTimer);
      window.clearTimeout(readyTimer);
    };
  }, [isOpen, user, anchorRef]);

  if (!user) return null;

  const mainMenuItems = menuItems.slice(0, 4);
  const additionalMenuItems = menuItems.slice(4);
  const displayName = user.displayName || user.name || user.username || 'Пользователь';
  const showSlotAvatar = phase === 'expand' || phase === 'ready';
  const contentVisible = phase === 'ready';

  const renderIcon = (itemId: string, iconName?: string, size: number = 18) => {
    switch (itemId) {
      case 'cabinet':
        return <User size={size} strokeWidth={1.5} />;
      case 'support':
        return <LifeBuoy size={size} strokeWidth={1.5} />;
      case 'access':
        return <Lock size={size} strokeWidth={1.5} />;
      case 'home':
        return <Home size={size} strokeWidth={1.5} />;
      case 'services':
        return <Wrench size={size} strokeWidth={1.5} />;
      case 'testimonials':
        return <Star size={size} strokeWidth={1.5} />;
      case 'contacts':
        return <Phone size={size} strokeWidth={1.5} />;
      default:
        switch (iconName) {
          case 'User':
            return <User size={size} strokeWidth={1.5} />;
          case 'LifeBuoy':
            return <LifeBuoy size={size} strokeWidth={1.5} />;
          case 'Lock':
            return <Lock size={size} strokeWidth={1.5} />;
          default:
            return <LayoutDashboard size={size} strokeWidth={1.5} />;
        }
    }
  };

  const renderAvatar = (className: string) => {
    if (avatarError) {
      return (
        <div className={`${className} ${styles.avatarFallback}`}>
          <User size={48} strokeWidth={1.2} />
        </div>
      );
    }

    if (isDefaultAvatar(user.avatar)) {
      return <ResolvedAvatar avatar={user.avatar} alt={displayName} className={className} />;
    }

    if (mediaType === 'video') {
      return (
        <video
          className={className}
          autoPlay
          loop
          muted
          playsInline
          onError={() => setAvatarError(true)}
        >
          <source src={user.avatar} type="video/mp4" />
          <source src={user.avatar} type="video/webm" />
          <source src={user.avatar} type="video/ogg" />
        </video>
      );
    }

    return (
      <ResolvedAvatar
        avatar={user.avatar}
        alt={displayName}
        className={className}
        onError={() => setAvatarError(true)}
      />
    );
  };

  return (
    <>
      <div
        className={`${styles.overlay} ${isOpen ? styles.visible : ''}`}
        aria-hidden="true"
      />

      {flyStyle && (
        <div className={styles.flyingAvatar} style={flyStyle} aria-hidden>
          {renderAvatar(styles.flyingAvatarMedia)}
        </div>
      )}

      <div
        ref={panelRef}
        className={[
          styles.panel,
          isOpen ? styles.open : '',
          phase === 'fly' ? styles.phaseFly : '',
          phase === 'expand' ? styles.phaseExpand : '',
          phase === 'ready' ? styles.phaseReady : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label="Профиль пользователя"
      >
        <button className={styles.closeButton} onClick={onClose} aria-label="Закрыть панель">
          <X size={20} strokeWidth={1.5} />
        </button>

        <div className={styles.header}>
          <div
            ref={avatarSlotRef}
            className={`${styles.avatarWrapper} ${showSlotAvatar ? styles.avatarSlotVisible : styles.avatarSlotHidden}`}
          >
            {renderAvatar(styles.avatar)}
          </div>
          <div
            className={`${styles.userInfo} ${contentVisible ? styles.contentShow : styles.contentHide}`}
          >
            <h2 className={styles.userName}>{displayName}</h2>
          </div>
        </div>

        <div className={`${styles.menuSection} ${contentVisible ? styles.contentShow : styles.contentHide}`}>
          <h3 className={styles.sectionTitle}>Аккаунт</h3>
          <nav className={styles.menuNav}>
            {mainMenuItems.map((item, index) => (
              <Link
                key={item.id}
                to={item.path}
                className={styles.menuItem}
                style={{ ['--i' as string]: index }}
                onClick={onClose}
              >
                <span className={styles.menuIcon}>{renderIcon(item.id, item.icon, 18)}</span>
                <span className={styles.menuLabel}>{item.label}</span>
                {item.adminOnly && <span className={styles.adminBadge}>ADMIN</span>}
              </Link>
            ))}
          </nav>
        </div>

        {additionalMenuItems.length > 0 && (
          <div className={`${styles.menuSection} ${contentVisible ? styles.contentShow : styles.contentHide}`}>
            <h3 className={styles.sectionTitle}>Дополнительно</h3>
            <nav className={styles.menuNav}>
              {additionalMenuItems.map((item, index) => (
                <Link
                  key={item.id}
                  to={item.path}
                  className={styles.menuItem}
                  style={{ ['--i' as string]: index }}
                  onClick={onClose}
                >
                  <span className={styles.menuIcon}>{renderIcon(item.id, item.icon, 18)}</span>
                  <span className={styles.menuLabel}>{item.label}</span>
                  {item.adminOnly && <span className={styles.adminBadge}>ADMIN</span>}
                </Link>
              ))}
            </nav>
          </div>
        )}

        <div className={`${styles.menuSection} ${contentVisible ? styles.contentShow : styles.contentHide}`}>
          <h3 className={styles.sectionTitle}>Контакты</h3>
          <div className={styles.menuNav}>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.menuItem}>
              <span className={styles.menuIcon}>
                <Mail size={18} strokeWidth={1.5} />
              </span>
              <span className={styles.menuLabel}>Email</span>
            </a>
            <a
              href={SUPPORT_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.menuItem}
            >
              <span className={styles.menuIcon}>
                <Send size={18} strokeWidth={1.5} />
              </span>
              <span className={styles.menuLabel}>Telegram</span>
            </a>
          </div>
        </div>

        <button
          className={`${styles.logoutButton} ${contentVisible ? styles.contentShow : styles.contentHide}`}
          onClick={() => {
            onLogout();
            onClose();
          }}
        >
          <span className={styles.logoutIcon}>
            <LogOut size={18} strokeWidth={1.5} />
          </span>
          <span className={styles.logoutText}>Выйти из аккаунта</span>
        </button>
      </div>
    </>
  );
};

export default ProfilePanel;
