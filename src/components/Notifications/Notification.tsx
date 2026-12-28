import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, Info, Warning, XCircle } from '@phosphor-icons/react';
import type { NotificationData } from './NotificationSystem';
import './Notification.css';

interface NotificationProps {
  data: NotificationData;
  onClose: () => void;
}

type SwipePhase = 'idle' | 'drag' | 'settle' | 'off';

/** Предлоги и союзы не остаются в конце строки: после них неразрывный пробел. */
const hangRussian = (text: string): string =>
  text
    .replace(
      /(^|[\s(«"])(а|в|во|и|к|ко|о|об|с|со|у|но|да|не|ни|из|за|на|по|от|до|для|при|над|под|про|без|или|либо|же|ли|бы)(\s+)/gi,
      '$1$2\u00A0',
    )
    .replace(/(\S)\s+([—–])\s+/g, '$1\u00A0$2 ')
    .replace(/(\d)\s+(%|мин|ч|д|шт)\b/gi, '$1\u00A0$2');

const Notification: React.FC<NotificationProps> = ({ data, onClose }) => {
  const [isClosing, setIsClosing] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [phase, setPhase] = useState<SwipePhase>('idle');
  const cardRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const expiresAtRef = useRef(0);
  const dragRef = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    dx: 0,
    tracking: false,
    locked: false,
  });

  const handleClose = () => {
    setIsClosing(true);
    window.setTimeout(onClose, 300);
  };

  useEffect(() => {
    if (!data.duration) return undefined;
    expiresAtRef.current = Date.now() + data.duration;
    const timer = window.setTimeout(() => {
      if (!draggingRef.current) handleClose();
    }, data.duration);
    return () => window.clearTimeout(timer);
  }, [data.duration]);

  const closeIfExpired = () => {
    if (expiresAtRef.current && Date.now() >= expiresAtRef.current) handleClose();
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isClosing || phase === 'off') return;
    if ((event.target as HTMLElement).closest('.notification-close')) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      tracking: true,
      locked: false,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.tracking || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx <= 0 || Math.abs(dy) > Math.abs(dx)) {
        drag.tracking = false;
        return;
      }
      drag.locked = true;
      draggingRef.current = true;
      setPhase('drag');
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const next = Math.max(0, dx);
    drag.dx = next;
    setDragX(next);
  };

  const finishSwipe = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (event.pointerId !== drag.pointerId || (!drag.tracking && !drag.locked)) return;
    drag.tracking = false;
    draggingRef.current = false;
    const width = cardRef.current?.offsetWidth ?? 280;
    const threshold = Math.min(120, Math.max(72, width * 0.34));
    if (drag.locked && drag.dx >= threshold) {
      setPhase('off');
      setDragX(width + 32);
      window.setTimeout(onClose, 220);
    } else if (drag.dx > 0) {
      setPhase('settle');
      setDragX(0);
      closeIfExpired();
    } else {
      setPhase('idle');
      setDragX(0);
      closeIfExpired();
    }
    drag.dx = 0;
    drag.locked = false;
  };

  const [, setClock] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setClock((value) => value + 1), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const formatTime = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Только что';
    if (diffMins < 60) return `${diffMins} мин назад`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)} ч назад`;
    return `${Math.floor(diffMins / 1440)} д назад`;
  };

  const getIcon = (type: NotificationData['type']) => {
    const props = { size: 20, weight: 'bold' as const };
    switch (type) {
      case 'success': return <CheckCircle {...props} />;
      case 'error': return <XCircle {...props} />;
      case 'warning': return <Warning {...props} />;
      case 'info':
      default: return <Info {...props} />;
    }
  };

  return (
    <div
      ref={cardRef}
      lang="ru"
      className={`notification-card ${data.type} ${isClosing ? 'closing' : ''} ${phase !== 'idle' ? `is-${phase}` : ''}`}
      style={{ '--swipe-x': `${dragX}px` } as React.CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishSwipe}
      onPointerCancel={finishSwipe}
      onPointerLeave={(event) => {
        if (dragRef.current.locked || event.pointerId !== dragRef.current.pointerId) return;
        dragRef.current.tracking = false;
      }}
    >
      <div className="notification-content">
        <div className="app-icon">{getIcon(data.type)}</div>
        <div className="notification-body">
          <div className="content-header">
            <h3>{hangRussian(data.title)}</h3>
            <span className="timestamp">{formatTime(data.timestamp)}</span>
          </div>
          <p>{hangRussian(data.message)}</p>
        </div>
        <button className="notification-close" type="button" aria-label="Закрыть" onClick={handleClose}>×</button>
      </div>
    </div>
  );
};

export default Notification;

    