interface ToastBarProps {
  message: string | null;
}

export function ToastBar({ message }: ToastBarProps) {
  if (!message) return null;
  return (
    <div
      id="toast"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 14,
        left: '50%',
        transform: 'translateX(-50%)',
        background: '#2f7bff',
        color: '#fff',
        padding: '10px 16px',
        borderRadius: 8,
        zIndex: 50,
        maxWidth: '90%',
        fontWeight: 600,
        fontSize: 13,
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      }}
    >
      {message}
    </div>
  );
}
