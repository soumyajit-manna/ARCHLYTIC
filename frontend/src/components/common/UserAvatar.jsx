function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U';
}

export default function UserAvatar({ className = '', user }) {
  const classes = `profile-avatar ${className}`.trim();

  return (
    <span className={classes} aria-label={`${user.name} profile`}>
      {user.avatar ? <img alt="" src={user.avatar} /> : getInitials(user.name)}
    </span>
  );
}
