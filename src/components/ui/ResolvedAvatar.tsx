import { useEffect, useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react';
import {
  getAvatarMediaKind,
  getAvatarVideoMime,
  isDefaultAvatar,
  resolveAvatarUrl,
} from '../../constants/auth';
import './ResolvedAvatar.css';

type ResolvedAvatarProps = {
  avatar?: string | null;
  alt?: string;
  className?: string;
  onError?: ImgHTMLAttributes<HTMLImageElement>['onError'];
};

/** Theme default silhouette, GIF/static image, or looping muted video (TG Premium / mp4). */
export function ResolvedAvatar({
  avatar,
  alt = 'Аватар',
  className,
  onError,
}: ResolvedAvatarProps) {
  const url = resolveAvatarUrl(avatar);
  const kind = getAvatarMediaKind(url);
  const [failed, setFailed] = useState(false);
  const [forceImage, setForceImage] = useState(false);

  useEffect(() => {
    setFailed(false);
    setForceImage(false);
  }, [url]);

  const mediaClassName = ['resolvedAvatarMedia', className].filter(Boolean).join(' ');

  const handleHardError = (event: SyntheticEvent<HTMLImageElement | HTMLVideoElement>) => {
    setFailed(true);
    onError?.(event as SyntheticEvent<HTMLImageElement>);
  };

  if (failed || kind === 'default' || isDefaultAvatar(url)) {
    return (
      <svg
        className={['avatarThemeDefault', className].filter(Boolean).join(' ')}
        viewBox="0 0 128 128"
        role="img"
        aria-label={alt}
        focusable="false"
        preserveAspectRatio="xMidYMid meet"
      >
        <circle cx="64" cy="48" r="22" fill="currentColor" />
        <path
          d="M30 112c5-22 18-34 34-34s29 12 34 34"
          fill="currentColor"
        />
      </svg>
    );
  }

  if (kind === 'video' && !forceImage) {
    return (
      <video
        className={mediaClassName}
        src={url}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-label={alt}
        onError={() => setForceImage(true)}
      >
        <source src={url} type={getAvatarVideoMime(url)} />
      </video>
    );
  }

  return (
    <img
      className={mediaClassName}
      src={url}
      alt={alt}
      decoding="async"
      onError={handleHardError}
    />
  );
}
