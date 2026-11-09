/** Ref-counted body scroll lock for overlapping overlays (burger + profile panel). */
let lockCount = 0;
let lockedScrollY = 0;

export function lockBodyScroll(): void {
  lockCount += 1;
  if (lockCount !== 1) return;

  lockedScrollY = window.scrollY;
  const { documentElement, body } = document;

  documentElement.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
  // iOS Safari: overflow:hidden alone does not stop touch scroll
  body.style.position = 'fixed';
  body.style.top = `-${lockedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.touchAction = 'none';
}

export function unlockBodyScroll(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount !== 0) return;

  const { documentElement, body } = document;
  documentElement.style.overflow = '';
  body.style.overflow = '';
  body.style.position = '';
  body.style.top = '';
  body.style.left = '';
  body.style.right = '';
  body.style.width = '';
  body.style.paddingRight = '';
  body.style.touchAction = '';
  window.scrollTo(0, lockedScrollY);
}
