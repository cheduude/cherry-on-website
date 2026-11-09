// src/components/Layout/Header/ProfilePanel.tsx
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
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

/** Один жест: круг от аватара (как ThemeToggle) */
const OPEN_MS = 700;
const CLOSE_MS = 360;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface ProfilePanelProps {
  isOpen: boolean;
  onClose: () => void;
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

export type ProfilePanelHandle = {
  requestClose: () => void;
};

type Phase = 'closed' | 'opening' | 'open' | 'closing';

const ProfilePanel = forwardRef<ProfilePanelHandle, ProfilePanelProps>(
  ({ isOpen, onClose, anchorRef, user, menuItems, onLogout }, ref) => {
    const location = useLocation();
    const panelRef = useRef<HTMLDivElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const phaseRef = useRef<Phase>('closed');
    const timersRef = useRef<number[]>([]);
    const runIdRef = useRef(0);
    const logoutAfterCloseRef = useRef(false);
    const pathRef = useRef(location.pathname);
    const restoreFocusRef = useRef<HTMLElement | null>(null);

    const [avatarError, setAvatarError] = useState(false);
    const [mediaType, setMediaType] = useState<'image' | 'video' | 'gif' | 'unknown'>('image');
    const [phase, setPhase] = useState<Phase>('closed');
    const [mounted, setMounted] = useState(false);
    const [expanded, setExpanded] = useState(false);

    const setPhaseSafe = (next: Phase) => {
      phaseRef.current = next;
      setPhase(next);
    };

    const clearTimers = () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };

    const addTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
      return id;
    };

    const prefersReducedMotion = () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyRevealOrigin = useCallback(() => {
      const panel = panelRef.current;
      const anchor = anchorRef?.current;
      if (!panel) return;

      const panelRect = panel.getBoundingClientRect();
      let originX = panelRect.width - 48;
      let originY = 72;
      let startR = 20;

      if (anchor) {
        const a = anchor.getBoundingClientRect();
        originX = a.left + a.width / 2 - panelRect.left;
        originY = a.top + a.height / 2 - panelRect.top;
        startR = Math.max(a.width, a.height) / 2 + 1;
      }

      const maxR =
        Math.ceil(
          Math.hypot(
            Math.max(originX, panelRect.width - originX),
            Math.max(originY, panelRect.height - originY),
          ),
        ) + 32;

      panel.style.setProperty('--reveal-x', `${originX}px`);
      panel.style.setProperty('--reveal-y', `${originY}px`);
      panel.style.setProperty('--reveal-r', `${startR}px`);
      panel.style.setProperty('--reveal-r-max', `${maxR}px`);
      panel.style.setProperty('--motion-ease', EASING);
      panel.style.setProperty('--open-ms', `${OPEN_MS}ms`);
      panel.style.setProperty('--close-ms', `${CLOSE_MS}ms`);
    }, [anchorRef]);

    const finishClose = useCallback(() => {
      clearTimers();
      runIdRef.current += 1;
      setExpanded(false);
      setPhaseSafe('closed');
      setMounted(false);
      onClose();

      const focusEl = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (focusEl && typeof focusEl.focus === 'function') {
        requestAnimationFrame(() => focusEl.focus());
      }

      if (logoutAfterCloseRef.current) {
        logoutAfterCloseRef.current = false;
        onLogout();
      }
    }, [onClose, onLogout]);

    const forceClose = useCallback(() => {
      finishClose();
    }, [finishClose]);

    const beginClose = useCallback(() => {
      const current = phaseRef.current;
      if (current === 'closed' || current === 'closing') return;

      // Mid-open interrupt — без кривой обратной анимации
      if (current === 'opening') {
        forceClose();
        return;
      }

      if (prefersReducedMotion()) {
        finishClose();
        return;
      }

      clearTimers();
      const runId = runIdRef.current;
      applyRevealOrigin();
      setExpanded(false);
      setPhaseSafe('closing');

      addTimer(() => {
        if (runId !== runIdRef.current) return;
        finishClose();
      }, CLOSE_MS + 20);
    }, [applyRevealOrigin, finishClose, forceClose]);

    useImperativeHandle(ref, () => ({ requestClose: beginClose }), [beginClose]);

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
      if (!mounted) return;
      lockBodyScroll();
      return () => unlockBodyScroll();
    }, [mounted]);

    useEffect(() => {
      if (pathRef.current === location.pathname) return;
      pathRef.current = location.pathname;
      if (mounted || phaseRef.current !== 'closed') forceClose();
    }, [location.pathname, mounted, forceClose]);

    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (!mounted) return;
        if (e.key === 'Escape') {
          beginClose();
          return;
        }
        if (
          e.key !== 'Tab' ||
          (phaseRef.current !== 'open' && phaseRef.current !== 'opening')
        ) {
          return;
        }
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [mounted, beginClose]);

    useEffect(() => {
      const onDown = (event: MouseEvent) => {
        if (!mounted) return;
        if (phaseRef.current !== 'open' && phaseRef.current !== 'opening') return;
        if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
          beginClose();
        }
      };
      document.addEventListener('mousedown', onDown);
      return () => document.removeEventListener('mousedown', onDown);
    }, [mounted, beginClose]);

    useEffect(() => {
      if (phase === 'opening' || phase === 'open') {
        closeBtnRef.current?.focus({ preventScroll: true });
      }
    }, [phase]);

    // Open
    useLayoutEffect(() => {
      if (!isOpen || !user) return;
      if (phaseRef.current !== 'closed') return;

      clearTimers();
      const runId = ++runIdRef.current;
      restoreFocusRef.current =
        (document.activeElement as HTMLElement) || anchorRef?.current || null;

      setMounted(true);
      setExpanded(false);
      applyRevealOrigin();

      if (prefersReducedMotion()) {
        setPhaseSafe('open');
        setExpanded(true);
        return;
      }

      setPhaseSafe('opening');

      // Кадр со startR, затем expand (один жест)
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (runId !== runIdRef.current) return;
          setExpanded(true);
        });
      });

      addTimer(() => {
        if (runId !== runIdRef.current) return;
        setPhaseSafe('open');
      }, OPEN_MS);

      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Parent closed while mounted
    useEffect(() => {
      if (isOpen || !mounted) return;
      if (phaseRef.current === 'open') beginClose();
      else if (phaseRef.current === 'opening') forceClose();
    }, [isOpen, mounted, beginClose, forceClose]);

    if (!user || (!isOpen && !mounted && phase === 'closed')) return null;

    const mainMenuItems = menuItems.slice(0, 4);
    const additionalMenuItems = menuItems.slice(4);
    const displayName = user.displayName || user.name || user.username || 'Пользователь';
    // Контент сразу с открытием — без ожидания конца circle-reveal
    const contentReady = mounted && phase !== 'closed' && phase !== 'closing';
    const overlayOn = mounted && phase !== 'closed';
    const overlayClosing = phase === 'closing';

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

    const ui = (
      <>
        <div
          className={`${styles.overlay} ${overlayOn ? styles.visible : ''} ${
            overlayClosing ? styles.fading : ''
          }`}
          aria-hidden="true"
        />

        <div
          ref={panelRef}
          className={[
            styles.panel,
            mounted ? styles.mounted : '',
            expanded ? styles.expanded : '',
            phase === 'opening' ? styles.opening : '',
            phase === 'open' ? styles.open : '',
            phase === 'closing' ? styles.closing : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="dialog"
          aria-modal="true"
          aria-label="Профиль пользователя"
        >
          <div className={styles.panelSurface} aria-hidden />

          <div
            className={`${styles.panelContent} ${
              contentReady ? styles.contentVisible : styles.contentHidden
            }`}
          >
            <button
              ref={closeBtnRef}
              className={styles.closeButton}
              onClick={beginClose}
              aria-label="Закрыть панель"
              tabIndex={contentReady ? 0 : -1}
            >
              <X size={20} strokeWidth={1.5} />
            </button>

            <div className={styles.header}>
              <div className={styles.avatarWrapper}>{renderAvatar(styles.avatar)}</div>
              <div className={styles.userInfo}>
                <h2 className={styles.userName}>{displayName}</h2>
              </div>
            </div>

            <div className={styles.menuSection}>
              <h3 className={styles.sectionTitle}>Аккаунт</h3>
              <nav className={styles.menuNav}>
                {mainMenuItems.map((item) => (
                  <Link
                    key={item.id}
                    to={item.path}
                    className={styles.menuItem}
                    onClick={forceClose}
                    tabIndex={contentReady ? 0 : -1}
                  >
                    <span className={styles.menuIcon}>{renderIcon(item.id, item.icon, 18)}</span>
                    <span className={styles.menuLabel}>{item.label}</span>
                    {item.adminOnly && <span className={styles.adminBadge}>ADMIN</span>}
                  </Link>
                ))}
              </nav>
            </div>

            {additionalMenuItems.length > 0 && (
              <div className={styles.menuSection}>
                <h3 className={styles.sectionTitle}>Дополнительно</h3>
                <nav className={styles.menuNav}>
                  {additionalMenuItems.map((item) => (
                    <Link
                      key={item.id}
                      to={item.path}
                      className={styles.menuItem}
                      onClick={forceClose}
                      tabIndex={contentReady ? 0 : -1}
                    >
                      <span className={styles.menuIcon}>
                        {renderIcon(item.id, item.icon, 18)}
                      </span>
                      <span className={styles.menuLabel}>{item.label}</span>
                      {item.adminOnly && <span className={styles.adminBadge}>ADMIN</span>}
                    </Link>
                  ))}
                </nav>
              </div>
            )}

            <div className={styles.menuSection}>
              <h3 className={styles.sectionTitle}>Контакты</h3>
              <div className={styles.menuNav}>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className={styles.menuItem}
                  tabIndex={contentReady ? 0 : -1}
                >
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
                  tabIndex={contentReady ? 0 : -1}
                >
                  <span className={styles.menuIcon}>
                    <Send size={18} strokeWidth={1.5} />
                  </span>
                  <span className={styles.menuLabel}>Telegram</span>
                </a>
              </div>
            </div>

            <button
              className={styles.logoutButton}
              onClick={() => {
                logoutAfterCloseRef.current = true;
                beginClose();
              }}
              tabIndex={contentReady ? 0 : -1}
            >
              <span className={styles.logoutIcon}>
                <LogOut size={18} strokeWidth={1.5} />
              </span>
              <span className={styles.logoutText}>Выйти из аккаунта</span>
            </button>
          </div>
        </div>
      </>
    );

    return createPortal(ui, document.body);
  },
);

ProfilePanel.displayName = 'ProfilePanel';

export default ProfilePanel;
