import { useState } from 'react';
import { X } from 'lucide-react';
import { getInitials } from '../lib/format';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function PersonAvatar({ name, src, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-lg'
        : 'h-11 w-11 text-sm';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-md object-cover object-top shrink-0 bg-[#E6ECEC]`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${dims} rounded-md shrink-0 flex items-center justify-center font-medium bg-[#E6F2F1] text-[#0B6B68]`}
    >
      {getInitials(name)}
    </div>
  );
}

const STATUS_COLOR_MAP: Record<string, string> = {
  Active: 'text-[#15803D]',
  Available: 'text-[#15803D]',
  Completed: 'text-[#15803D]',
  Paid: 'text-[#15803D]',
  Discharged: 'text-[#4C5F61]',
  Admitted: 'text-[#B45309]',
  Scheduled: 'text-[#0B6B68]',
  'Checked In': 'text-[#B45309]',
  'In Consultation': 'text-[#0B6B68]',
  'On Leave': 'text-[#B45309]',
  Pending: 'text-[#B45309]',
  Partial: 'text-[#B45309]',
  Cancelled: 'text-[#B91C1C]',
  Overdue: 'text-[#B91C1C]',
};

export function StatusLabel({ status }: { status: string }) {
  const colorClass = STATUS_COLOR_MAP[status] ?? 'text-[#4C5F61]';
  return <span className={`font-medium whitespace-nowrap ${colorClass}`}>{status}</span>;
}

interface SlideOverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
}

export function SlideOver({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-xl',
  children,
}: SlideOverProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="fixed inset-0 bg-[#0F1F20]/30 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 flex h-full w-full ${widthClass} flex-col bg-white border-l border-[#DFE5E5]`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DFE5E5] px-6 py-5">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#0F1F20] truncate">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-[#4C5F61] truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-md p-2 text-[#4C5F61] hover:bg-[#F5F7F7] hover:text-[#0F1F20] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-[#DFE5E5] bg-white rounded-md px-6 py-14 text-center">
      <h3 className="text-base font-semibold text-[#0F1F20]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#4C5F61]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 rounded-md bg-[#0B6B68] px-4 py-2 text-sm font-medium text-white hover:bg-[#085552] transition-colors whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
