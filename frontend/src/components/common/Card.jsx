export default function Card({ children, className = '', ...props }) {
  return (
    <div className={`surface-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}
