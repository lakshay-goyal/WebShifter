export function AnnouncementBar({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div
      role="region"
      aria-label="Announcement"
      className="bg-on-surface px-margin py-2.5 text-center"
    >
      <p className="type-body-sm text-surface wrap-anywhere">{text}</p>
    </div>
  );
}
