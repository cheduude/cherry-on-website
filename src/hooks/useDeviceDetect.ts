import { useEffect, useState } from 'react';

/** Десктоп — от 1024px; всё уже (телефоны + планшеты) = non-desktop / burger layout */
const NON_DESKTOP_QUERY = '(max-width: 1023px)';

export const useDeviceDetect = () => {
  const [isMobile, setIsMobile] = useState(() =>
    window.matchMedia(NON_DESKTOP_QUERY).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(NON_DESKTOP_QUERY);
    const updateIsMobile = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    mediaQuery.addEventListener('change', updateIsMobile);
    return () => mediaQuery.removeEventListener('change', updateIsMobile);
  }, []);

  return { isMobile };
};
