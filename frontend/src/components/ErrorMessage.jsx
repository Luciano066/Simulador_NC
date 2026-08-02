export function ErrorMessage({ label, message }) {
  if (!message) return null;

  return (
    <p className="error" role="alert" aria-live="assertive" aria-atomic="true">
      <strong className="error-label">{label}:</strong>{" "}
      <span>{message}</span>
    </p>
  );
}
