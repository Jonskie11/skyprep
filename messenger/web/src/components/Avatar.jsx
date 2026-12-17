import { initials } from '../api.js';

export function Avatar({ user, size = 42, imageOnly = true }) {
  const name = user?.name || '?';
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.32) };
  if (user?.avatarUrl && imageOnly) {
    return <img className="avatar" src={user.avatarUrl} alt="" style={style} referrerPolicy="no-referrer" />;
  }
  return (
    <span className="avatar avatar-letter" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
