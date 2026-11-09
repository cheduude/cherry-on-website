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
const FLY_MS = 420;
const COLLAPSE_MS = 360;
const LAND_MS = 40;
const CONTENT_IN_AT = 680; // почти конец expand (0.7s)
const FLY_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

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

type AnimPhase =
  | 'idle'
  | 'fly-in'
  | 'land'
  | 'expand'
  | 'ready'
  | 'collapse'
  | 'fly-out';

type Geom = {
  originX: number;
  originY: number;
  startR: number;
  from: DOMRect;
  to: DOMRect;
  anchorRadius: string;
};

const ProfilePanel = forwardRef<ProfilePanelHandle, ProfilePanelProps>(
  ({ isOpen, onClose, anchorRef, user, menuItems, onLogout }, ref) => {
    const location = useLocation();
    const panelRef = useRef<HTMLDivElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const avatarSlotRef = useRef<HTMLDivElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const geomRef = useRef<Geom | null>(null);
    const phaseRef = useRef<AnimPhase>('idle');
    const timersRef = useRef<number[]>([]);
    const logoutAfterCloseRef = useRef(false);
    const pathRef = useRef(location.pathname);
    const runIdRef = useRef(0);
    const restoreFocusRef = useRef<HTMLElement | null>(null);

    const [avatarError, setAvatarError] = useState(false);
    const [mediaType, setMediaType] = useState<'image' | 'video' | 'gif' | 'unknown'>('image');
    const [phase, setPhase] = useState<AnimPhase>('idle');
    const [flyStyle, setFlyStyle] = useState<React.CSSProperties | null>(null);
    const [mounted, setMounted] = useState(false);

    const setPhaseSafe = (next: AnimPhase) => {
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

    const finishClose = useCallback(() => {
      clearTimers();
      runIdRef.current += 1;
      setFlyStyle(null);
      setPhaseSafe('idle');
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

    // Scroll-lock только по mounted — не на каждую phase
    useEffect(() => {
      if (!mounted) return;
      lockBodyScroll();
      return () => unlockBodyScroll();
    }, [mounted]);

    const measureGeom = (): Geom | null => {
      const panel = panelRef.current;
      const slot = avatarSlotRef.current;
      const anchor = anchorRef?.current;
      if (!panel || !slot || !anchor) return null;

      const prevVis = panel.style.visibility;
      const prevOp = panel.style.opacity;
      const prevPe = panel.style.pointerEvents;
      panel.style.visibility = 'visible';
      panel.style.opacity = '1';
      panel.style.pointerEvents = 'none';

      const from = anchor.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const originX = to.left + to.width / 2 - panelRect.left;
      const originY = to.top + to.height / 2 - panelRect.top;
      const startR = Math.max(to.width, to.height) / 2 + 1;
      const maxR =
        Math.ceil(
          Math.hypot(
            Math.max(originX, panelRect.width - originX),
            Math.max(originY, panelRect.height - originY),
          ),
        ) + 24;

      panel.style.visibility = prevVis;
      panel.style.opacity = prevOp;
      panel.style.pointerEvents = prevPe;

      panel.style.setProperty('--reveal-x', `${originX}px`);
      panel.style.setProperty('--reveal-y', `${originY}px`);
      panel.style.setProperty('--reveal-r', `${startR}px`);
      panel.style.setProperty('--reveal-r-max', `${maxR}px`);

      const geom: Geom = {
        originX,
        originY,
        startR,
        from,
        to,
        anchorRadius: getComputedStyle(anchor).borderRadius || '10px',
      };
      geomRef.current = geom;
      return geom;
    };

    const beginClose = useCallback(() => {
      const current = phaseRef.current;
      if (current === 'collapse' || current === 'fly-out' || current === 'idle') return;

      // Во время открытия — мгновенно, без кривого замера слота
      if (current === 'fly-in' || current === 'land' || current === 'expand') {
        forceClose();
        return;
      }

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        finishClose();
        return;
      }

      clearTimers();
      const runId = runIdRef.current;

      const geom = geomRef.current || measureGeom();
      const slot = avatarSlotRef.current;
      const anchor = anchorRef?.current;
      if (!geom || !slot || !anchor) {
        finishClose();
        return;
      }

      const from = slot.getBoundingClientRect();
      const to = anchor.getBoundingClientRect();

      // Handoff сразу: flying поверх слота, слот прячем — без «дыры» на collapse
      setFlyStyle({
        position: 'fixed',
        left: from.left,
        top: from.top,
        width: from.width,
        height: from.height,
        borderRadius: '30px',
        zIndex: 1100,
        margin: 0,
        padding: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        transition: 'none',
        boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
      });
      setPhaseSafe('collapse');

      addTimer(() => {
        if (runId !== runIdRef.current) return;
        setPhaseSafe('fly-out');

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (runId !== runIdRef.current) return;
            setFlyStyle((prev) =>
              prev
                ? {
                    ...prev,
                    left: to.left,
                    top: to.top,
                    width: to.width,
                    height: to.height,
                    borderRadius: geom.anchorRadius,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                    transition: [
                      `left ${FLY_MS}ms ${FLY_EASING}`,
                      `top ${FLY_MS}ms ${FLY_EASING}`,
                      `width ${FLY_MS}ms ${FLY_EASING}`,
                      `height ${FLY_MS}ms ${FLY_EASING}`,
                      `border-radius ${FLY_MS}ms ${FLY_EASING}`,
                      `box-shadow ${FLY_MS}ms ${FLY_EASING}`,
                    ].join(', '),
                  }
                : prev,
            );
          });
        });

        addTimer(() => {
          if (runId !== runIdRef.current) return;
          finishClose();
        }, FLY_MS + 40);
      }, COLLAPSE_MS);
    }, [anchorRef, finishClose, forceClose]);

    useImperativeHandle(ref, () => ({ requestClose: beginClose }), [beginClose]);

    useEffect(() => {
      if (pathRef.current === location.pathname) return;
      pathRef.current = location.pathname;
      if (mounted || phaseRef.current !== 'idle') forceClose();
    }, [location.pathname, mounted, forceClose]);

    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && mounted) beginClose();
        if (e.key !== 'Tab' || !mounted || phaseRef.current !== 'ready') return;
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
        if (phaseRef.current !== 'ready') return;
        if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
          beginClose();
        }
      };
      document.addEventListener('mousedown', onDown);
      return () => document.removeEventListener('mousedown', onDown);
    }, [mounted, beginClose]);

    useEffect(() => {
      if (phase === 'ready') {
        closeBtnRef.current?.focus({ preventScroll: true });
      }
    }, [phase]);

    // Открытие
    useLayoutEffect(() => {
      if (!isOpen || !user) return;
      if (phaseRef.current !== 'idle') return;

      clearTimers();
      const runId = ++runIdRef.current;
      restoreFocusRef.current =
        (document.activeElement as HTMLElement) || anchorRef?.current || null;
      setMounted(true);

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || !anchorRef?.current) {
        setPhaseSafe('ready');
        setFlyStyle(null);
        return;
      }

      const geom = measureGeom();
      if (!geom || geom.to.width < 8) {
        // слот ещё не измерен — без анимации
        setPhaseSafe('ready');
        setFlyStyle(null);
        return;
      }

      setFlyStyle({
        position: 'fixed',
        left: geom.from.left,
        top: geom.from.top,
        width: geom.from.width,
        height: geom.from.height,
        borderRadius: geom.anchorRadius,
        zIndex: 1100,
        margin: 0,
        padding: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        transition: 'none',
        boxShadow: '0 8px 20px rgba(0,0,0,0.25)',
      });
      setPhaseSafe('fly-in');

      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (runId !== runIdRef.current) return;
          setFlyStyle((prev) =>
            prev
              ? {
                  ...prev,
                  left: geom.to.left,
                  top: geom.to.top,
                  width: geom.to.width,
                  height: geom.to.height,
                  borderRadius: '30px',
                  transition: [
                    `left ${FLY_MS}ms ${FLY_EASING}`,
                    `top ${FLY_MS}ms ${FLY_EASING}`,
                    `width ${FLY_MS}ms ${FLY_EASING}`,
                    `height ${FLY_MS}ms ${FLY_EASING}`,
                    `border-radius ${FLY_MS}ms ${FLY_EASING}`,
                  ].join(', '),
                }
              : prev,
          );
        });
      });

      addTimer(() => {
        if (runId !== runIdRef.current) return;
        setPhaseSafe('land');
        addTimer(() => {
          if (runId !== runIdRef.current) return;
          setFlyStyle(null);
          setPhaseSafe('expand');
          addTimer(() => {
            if (runId !== runIdRef.current) return;
            setPhaseSafe('ready');
          }, CONTENT_IN_AT);
        }, LAND_MS);
      }, FLY_MS);

      return () => {
        cancelAnimationFrame(raf);
        // не clearTimers здесь при unmount-only: смена user не должна рвать run
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // если панель закрыли снаружи (isOpen false) пока mounted — дочистить
    useEffect(() => {
      if (isOpen || !mounted) return;
      const current = phaseRef.current;
      if (current === 'ready') {
        beginClose();
        return;
      }
      if (current !== 'collapse' && current !== 'fly-out' && current !== 'idle') {
        forceClose();
      }
    }, [isOpen, mounted, beginClose, forceClose]);

    if (!user || (!isOpen && !mounted && phase === 'idle')) return null;

    const mainMenuItems = menuItems.slice(0, 4);
    const additionalMenuItems = menuItems.slice(4);
    const displayName = user.displayName || user.name || user.username || 'Пользователь';
    // На land слот уже виден под fly — без мигания при handoff
    const showSlotAvatar =
      phase === 'land' || phase === 'expand' || phase === 'ready';
    const contentVisible = phase === 'ready';
    const chromeVisible = phase === 'ready';
    // Оверлей держим и на collapse; гасим на fly-out / idle
    const overlayVisible =
      mounted && phase !== 'idle' && phase !== 'fly-out';
    const overlayFading = phase === 'collapse';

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
          ref={overlayRef}
          className={`${styles.overlay} ${overlayVisible ? styles.visible : ''} ${
            overlayFading ? styles.fading : ''
          }`}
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
            mounted ? styles.open : '',
            phase === 'fly-in' ? styles.phaseFlyIn : '',
            phase === 'land' ? styles.phaseLand : '',
            phase === 'expand' ? styles.phaseExpand : '',
            phase === 'ready' ? styles.phaseReady : '',
            phase === 'collapse' ? styles.phaseCollapse : '',
            phase === 'fly-out' ? styles.phaseFlyOut : '',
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
              chromeVisible ? styles.panelContentVisible : styles.panelContentHidden
            }`}
          >
            <button
              ref={closeBtnRef}
              className={styles.closeButton}
              onClick={beginClose}
              aria-label="Закрыть панель"
            >
              <X size={20} strokeWidth={1.5} />
            </button>

            <div className={`${styles.header} ${contentVisible ? styles.headerReady : ''}`}>
              <div
                ref={avatarSlotRef}
                className={`${styles.avatarWrapper} ${
                  showSlotAvatar ? styles.avatarSlotVisible : styles.avatarSlotHidden
                }`}
              >
                {renderAvatar(styles.avatar)}
              </div>
              <div
                className={`${styles.userInfo} ${
                  contentVisible ? styles.contentShow : styles.contentHide
                }`}
              >
                <h2 className={styles.userName}>{displayName}</h2>
              </div>
            </div>

            <div
              className={`${styles.menuSection} ${
                contentVisible ? styles.contentShow : styles.contentHide
              }`}
            >
              <h3 className={styles.sectionTitle}>Аккаунт</h3>
              <nav className={styles.menuNav}>
                {mainMenuItems.map((item, index) => (
                  <Link
                    key={item.id}
                    to={item.path}
                    className={styles.menuItem}
                    style={{ ['--i' as string]: index }}
                    onClick={forceClose}
                  >
                    <span className={styles.menuIcon}>{renderIcon(item.id, item.icon, 18)}</span>
                    <span className={styles.menuLabel}>{item.label}</span>
                    {item.adminOnly && <span className={styles.adminBadge}>ADMIN</span>}
                  </Link>
                ))}
              </nav>
            </div>

            {additionalMenuItems.length > 0 && (
              <div
                className={`${styles.menuSection} ${
                  contentVisible ? styles.contentShow : styles.contentHide
                }`}
              >
                <h3 className={styles.sectionTitle}>Дополнительно</h3>
                <nav className={styles.menuNav}>
                  {additionalMenuItems.map((item, index) => (
                    <Link
                      key={item.id}
                      to={item.path}
                      className={styles.menuItem}
                      style={{ ['--i' as string]: index }}
                      onClick={forceClose}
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

            <div
              className={`${styles.menuSection} ${
                contentVisible ? styles.contentShow : styles.contentHide
              }`}
            >
              <h3 className={styles.sectionTitle}>Контакты</h3>
              <div className={styles.menuNav}>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className={styles.menuItem}
                  style={{ ['--i' as string]: 0 }}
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
                  style={{ ['--i' as string]: 1 }}
                >
                  <span className={styles.menuIcon}>
                    <Send size={18} strokeWidth={1.5} />
                  </span>
                  <span className={styles.menuLabel}>Telegram</span>
                </a>
              </div>
            </div>

            <button
              className={`${styles.logoutButton} ${
                contentVisible ? styles.contentShow : styles.contentHide
              }`}
              onClick={() => {
                logoutAfterCloseRef.current = true;
                beginClose();
              }}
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
