"use client";

import { useEffect, useState } from "react";

/** Confirmación de dos toques (en vez de window.confirm): el primer toque arma, el segundo ejecuta. */
export function ConfirmButton({
  children,
  prompt,
  onConfirm,
  className = "btn danger",
  disabled,
}: {
  children: React.ReactNode;
  prompt: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? prompt : children}
    </button>
  );
}
