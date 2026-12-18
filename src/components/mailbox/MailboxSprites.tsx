import React from 'react';

interface SpriteImgProps {
  src: string;
  size: number;
  aspectRatio: number; // naturalWidth / naturalHeight
  className?: string;
}

/**
 * Renders an extracted 32-bit pixel-art sprite from `/mailbox/*.webp`.
 * Uses `imageRendering: 'auto'` so downscaling to non-integer UI sizes (14-28px)
 * keeps outlines smooth and well-proportioned without jagged aliasing.
 */
const MailboxSpriteImg: React.FC<SpriteImgProps> = ({
  src,
  size,
  aspectRatio,
  className = '',
}) => {
  const width = aspectRatio >= 1 ? size : Math.round(size * aspectRatio);
  const height = aspectRatio >= 1 ? Math.round(size / aspectRatio) : size;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      draggable={false}
      decoding="async"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        imageRendering: 'auto',
      }}
      className={`shrink-0 object-contain select-none pointer-events-none ${className}`}
    />
  );
};

// 1. Closed Envelope (128x90 -> ratio ~1.422)
export const ClosedEnvelopeSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/envelope-closed.webp"
    size={size}
    aspectRatio={128 / 90}
    className={className}
  />
);

// 2. Unread Envelope (140x120 -> ratio ~1.167)
export const UnreadEnvelopeSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/envelope-unread.webp"
    size={size}
    aspectRatio={140 / 120}
    className={className}
  />
);

// 3. Empty Mailbox (146x150 -> ratio ~0.973)
export const EmptyMailboxSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 92,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/mailbox-empty.webp"
    size={size}
    aspectRatio={146 / 150}
    className={className}
  />
);

// 4. Dynamic Postage Stamp (155x160 -> base WebP + crisp dynamic season label)
export interface PostageStampSpriteProps {
  season: number;
  round?: number;
  showRound?: boolean;
  size?: number;
  className?: string;
}

export const PostageStampSprite: React.FC<PostageStampSpriteProps> = ({
  season,
  round = 0,
  showRound = false,
  size = 74,
  className = '',
}) => {
  const label = showRound && round > 0 ? `T${season} · J${round}` : `FOOTBITO · T${season}`;
  const height = Math.round((size * 160) / 155);
  const fontSize = Math.max(7.5, Math.round(size * 0.115 * 10) / 10);

  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: `${size}px`, height: `${height}px` }}
      className={`relative shrink-0 select-none ${className}`}
    >
      <img
        src="/mailbox/stamp-base.webp"
        alt=""
        aria-hidden="true"
        width={size}
        height={height}
        draggable={false}
        decoding="async"
        style={{ imageRendering: 'auto' }}
        className="w-full h-full object-contain pointer-events-none"
      />
      <span
        style={{ fontSize: `${fontSize}px`, bottom: '15.5%' }}
        className="absolute inset-x-[10%] text-center font-mono font-extrabold tracking-tight leading-none text-[#2C3A32] whitespace-nowrap pointer-events-none"
      >
        {label}
      </span>
    </div>
  );
};

// 5. Retirement Boot Icon (96x62 -> ratio ~1.548)
export const RetirementBootSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/icon-retirement.webp"
    size={size}
    aspectRatio={96 / 62}
    className={className}
  />
);

// 6. Youth Clipboard Icon (72x96 -> ratio 0.75)
export const YouthClipboardSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/icon-youth.webp"
    size={size}
    aspectRatio={72 / 96}
    className={className}
  />
);

// 7. Club Notice Scroll Icon (87x96 -> ratio ~0.906)
export const ClubNoticeScrollSprite: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => (
  <MailboxSpriteImg
    src="/mailbox/icon-notice.webp"
    size={size}
    aspectRatio={87 / 96}
    className={className}
  />
);

// 8. Youth Academy Director Portrait (126x128 -> square framed avatar matching PlayerAvatar)
export interface YouthDirectorAvatarProps {
  primaryColor?: string;
  size?: number;
  className?: string;
}

export const YouthDirectorAvatar: React.FC<YouthDirectorAvatarProps> = ({
  size = 44,
  className = '',
}) => (
  <img
    src="/mailbox/director-avatar.webp"
    alt="Director de Cantera"
    width={size}
    height={size}
    draggable={false}
    decoding="async"
    style={{ width: `${size}px`, height: `${size}px`, imageRendering: 'auto' }}
    className={`shrink-0 object-contain select-none ${className}`}
  />
);
