// ================================================
// src/components/Auth/TelegramWidgetPortal.tsx
// ================================================
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const BOT_USERNAME = 'main_cherryon_bot';

interface TelegramWidgetPortalProps {
  buttonRef: React.RefObject<HTMLDivElement | null>;
  isVisible: boolean;
  /** Имя глобального callback для data-onauth (по умолчанию onTelegramAuth). */
  authCallbackName?: string;
  /**
   * portal — fixed overlay (страница auth).
   * inline — виджет в самом placeholder (профиль), без рассинхрона при сдвиге вёрстки.
   */
  placement?: 'portal' | 'inline';
  /** Пересчёт позиции portal при смене layout (ошибки, анимации и т.п.). */
  layoutKey?: string | number;
  /** Показывать аватар в кнопке Login Widget (чёрная плашка при dark theme). */
  userpic?: boolean;
}

function mountTelegramScript(
  host: HTMLElement,
  authCallbackName: string,
  userpic: boolean,
): () => void {
  host.innerHTML = '';
  host.style.background = 'transparent';
  host.style.colorScheme = 'only light';

  const script = document.createElement('script');
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.async = true;
  script.setAttribute('data-telegram-login', BOT_USERNAME);
  script.setAttribute('data-size', 'large');
  script.setAttribute('data-radius', '12');
  script.setAttribute('data-onauth', `${authCallbackName}(user)`);
  script.setAttribute('data-request-access', 'write');
  script.setAttribute('data-userpic', userpic ? 'true' : 'false');

  script.onerror = () => {
    console.error('Failed to load Telegram widget');
  };

  host.appendChild(script);

  return () => {
    host.innerHTML = '';
  };
}

export default function TelegramWidgetPortal({
  buttonRef,
  isVisible,
  authCallbackName = 'onTelegramAuth',
  placement = 'portal',
  layoutKey = '',
  userpic = true,
}: TelegramWidgetPortalProps) {

  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
    height: 0
  });

  const [isFirefox, setIsFirefox] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    setIsFirefox(ua.includes('firefox'));
  }, []);

  // Inline: скрипт прямо в placeholder — следует за вёрсткой
  useEffect(() => {
    if (placement !== 'inline' || !isVisible || !buttonRef.current) return;
    return mountTelegramScript(buttonRef.current, authCallbackName, userpic);
  }, [placement, isVisible, buttonRef, authCallbackName, userpic]);

  // Portal: позиционирование fixed
  useEffect(() => {
    if (placement !== 'portal' || !isVisible || !buttonRef.current) return;

    const updatePosition = () => {
      if (!buttonRef.current) return;

      const rect = buttonRef.current.getBoundingClientRect();

      setPosition((current) => {
        if (
          current.top === rect.top &&
          current.left === rect.left &&
          current.width === rect.width &&
          current.height === rect.height
        ) {
          return current;
        }

        return {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height
        };
      });
    };

    updatePosition();

    const trackingStartedAt = window.performance.now();
    let trackingFrame = 0;
    const trackAnimatedPosition = () => {
      updatePosition();
      if (window.performance.now() - trackingStartedAt < 500) {
        trackingFrame = window.requestAnimationFrame(trackAnimatedPosition);
      }
    };
    trackingFrame = window.requestAnimationFrame(trackAnimatedPosition);

    const resizeObserver = new ResizeObserver(() => {
      updatePosition();
    });

    resizeObserver.observe(buttonRef.current);
    // Высота страницы меняется при появлении ошибок — слот едет, размер слота нет
    resizeObserver.observe(document.documentElement);

    const handleScrollOrResize = () => {
      requestAnimationFrame(updatePosition);
    };

    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    return () => {
      window.cancelAnimationFrame(trackingFrame);
      resizeObserver.disconnect();
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [placement, isVisible, buttonRef, layoutKey]);

  // Portal: вставка скрипта в портал-контейнер
  useEffect(() => {
    if (placement !== 'portal' || !containerRef.current || !isVisible) return;
    return mountTelegramScript(containerRef.current, authCallbackName, userpic);
  }, [placement, isVisible, authCallbackName, userpic]);

  if (placement === 'inline' || !isVisible) return null;

  const root = document.getElementById('tg-root');
  if (!root) return null;

  const portalStyle: React.CSSProperties = {
    position: 'fixed',
    top: position.top,
    left: position.left,
    width: position.width,
    height: position.height,
    zIndex: 999999,
    pointerEvents: 'auto',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center'
  };

  if (isFirefox) {
    portalStyle.transform = 'none';
    portalStyle.willChange = 'auto';
    portalStyle.isolation = 'isolate';
  }

  return createPortal(
    <div
      className={`tg-real-widget ${isFirefox ? 'tg-firefox-fix' : ''}`}
      style={portalStyle}
      data-testid="telegram-widget-portal"
    >
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center'
        }}
      />
    </div>,
    root
  );
}
