export default function Input({ className = '', label, id, ...props }) {
  return (
    <div className={`field ${className}`.trim()}>
      {label && <label className="field__label" htmlFor={id}>{label}</label>}
      <input className="field__input" id={id} {...props} />
    </div>
  );
}
