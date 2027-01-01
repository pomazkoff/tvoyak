"use client";

export function SyncBanner({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <p className="sync-banner" role="status">
      Переподключаемся…
    </p>
  );
}
