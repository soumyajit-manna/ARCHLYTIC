import { Link } from 'react-router-dom';

export default function Button({
  children,
  className = '',
  href,
  icon: Icon,
  size = 'default',
  variant = 'primary',
  ...props
}) {
  const classes = `button button--${variant} button--${size} ${className}`.trim();
  const content = (
    <>
      {children}
      {Icon && <Icon aria-hidden="true" size={16} />}
    </>
  );

  if (href?.startsWith('/')) {
    return (
      <Link className={classes} to={href} {...props}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a className={classes} href={href} {...props}>
        {content}
      </a>
    );
  }

  return (
    <button className={classes} {...props}>
      {content}
    </button>
  );
}
