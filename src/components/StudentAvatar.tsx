import { memo, useState } from 'react';

interface StudentAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export const StudentAvatar = memo(function StudentAvatar({
  name,
  size = 'md',
}: StudentAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const safeName = typeof name === 'string' ? name : 'Student';
  const initials =
    safeName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'ST';

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-base'
        : 'w-10 h-10 text-sm';

  const pixelDim = size === 'sm' ? 36 : size === 'lg' ? 56 : 40;

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-gradient-to-br from-violet-600/20 to-indigo-700/25 dark:from-violet-600/40 dark:to-indigo-900/60 border border-violet-500/35 flex items-center justify-center font-display font-semibold text-violet-900 dark:text-violet-100 shrink-0`}
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src="/src/assets/images/avatar_student_user_1796219010233.jpg"
      alt={`${safeName} profile avatar`}
      width={pixelDim}
      height={pixelDim}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-xl object-cover border border-violet-500/30 pp-surface-inset shrink-0`}
    />
  );
});
