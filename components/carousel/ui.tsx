"use client";
// ─────────────────────────────────────────────────────────────────────────────
// The handful of pieces the carousel screens share. Inline styles, like the
// rest of the modals in this app.
// ─────────────────────────────────────────────────────────────────────────────
import type { CSSProperties, ReactNode } from "react";

export const inputStyle: CSSProperties = {
  width: "100%", padding: "8px 10px", borderRadius: "7px", resize: "none",
  background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
  color: "rgba(255,255,255,0.85)", fontSize: "12px", fontFamily: "inherit",
  outline: "none", lineHeight: 1.5,
};

export const labelStyle: CSSProperties = {
  fontSize: "10px", color: "rgba(255,255,255,0.4)",
  letterSpacing: "0.06em", textTransform: "uppercase",
};

export const btn = (tone: "ghost" | "neutral" | "accent" | "danger" = "neutral"): CSSProperties => {
  const tones = {
    ghost: ["rgba(255,255,255,0.5)", "transparent", "rgba(255,255,255,0.1)"],
    neutral: ["rgba(255,255,255,0.75)", "rgba(255,255,255,0.06)", "rgba(255,255,255,0.12)"],
    accent: ["rgba(94,234,212,0.95)", "rgba(45,212,191,0.12)", "rgba(45,212,191,0.35)"],
    danger: ["rgba(248,113,113,0.9)", "rgba(248,113,113,0.08)", "rgba(248,113,113,0.25)"],
  }[tone];
  return {
    padding: "8px 14px", borderRadius: "8px", border: `1px solid ${tones[2]}`,
    background: tones[1], color: tones[0], cursor: "pointer",
    fontSize: "12px", fontWeight: 500, fontFamily: "inherit", whiteSpace: "nowrap",
  };
};

export function Modal({
  onClose, width = 720, children,
}: { onClose: () => void; width?: number; children: ReactNode }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 200, display: "flex",
        alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", padding: "24px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: `min(${width}px, 100%)`, maxHeight: "88vh", overflowY: "auto",
          display: "flex", flexDirection: "column", gap: "16px", padding: "22px",
          borderRadius: "16px", background: "rgba(18,20,23,0.98)",
          border: "1px solid rgba(255,255,255,0.09)", boxShadow: "0 24px 64px rgba(0,0,0,0.6)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function ModalHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <div style={{ fontSize: "15px", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>{title}</div>
      {subtitle && (
        <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.35)", marginTop: "4px", lineHeight: 1.5 }}>
          {subtitle}
        </div>
      )}
    </div>
  );
}

export function Field({
  label, hint, children,
}: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <div style={labelStyle}>{label}</div>
      {hint && <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.3)", lineHeight: 1.5 }}>{hint}</div>}
      {children}
    </div>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: "11px", color: "rgba(248,113,113,0.9)", lineHeight: 1.5 }}>{children}</div>
  );
}
