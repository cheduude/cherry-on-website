import { useEffect, useRef } from 'react';
import './AuthBackground.css';

const AuthBackground = () => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      if (motion.matches) {
        video.pause();
        return;
      }
      video.play().catch(() => {});
    };

    apply();
    motion.addEventListener('change', apply);
    return () => motion.removeEventListener('change', apply);
  }, []);

  return (
    <div className="prism-canvas-wrap" aria-hidden>
      <video
        ref={videoRef}
        className="prism-canvas"
        src="/auth/prism-blur.mp4?v=2"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      />
    </div>
  );
};

export default AuthBackground;
