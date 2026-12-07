import React from 'react';
import {
  ClosedEnvelopeSprite,
  PostageStampSprite,
  UnreadEnvelopeSprite,
  YouthDirectorAvatar,
} from './mailbox/MailboxSprites';

interface PixelMailIconProps {
  hasUnread?: boolean;
  size?: number;
  className?: string;
}

/**
 * Compatibility wrapper around the 32-bit Pixel Art Mailbox Sprite Kit.
 */
export const PixelMailIcon: React.FC<PixelMailIconProps> = ({
  hasUnread = false,
  size = 24,
  className = '',
}) =>
  hasUnread ? (
    <UnreadEnvelopeSprite size={size} className={className} />
  ) : (
    <ClosedEnvelopeSprite size={size} className={className} />
  );

export const PixelAcademyDirectorAvatar: React.FC<{
  primaryColor?: string;
  size?: number;
}> = ({ primaryColor = '#1F7A47', size = 44 }) => (
  <YouthDirectorAvatar primaryColor={primaryColor} size={size} />
);

export const PixelPostalStamp: React.FC<{
  season: number;
  round?: number;
}> = ({ season, round = 0 }) => (
  <PostageStampSprite season={season} round={round} />
);
