import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  RotateCcw,
  CircleDot,
  Flag,
  ShieldAlert,
  PauseCircle,
} from 'lucide-react';

const STATUS_MAP = {
  todo: { label: 'To Do', cls: 'chip-neutral', Icon: CircleDot },
  in_progress: { label: 'In Progress', cls: 'chip-info', Icon: Clock },
  under_review: { label: 'Under Review', cls: 'chip-violet', Icon: Eye },
  revision_required: { label: 'Revision Required', cls: 'chip-warning', Icon: RotateCcw },
  revision_requested: { label: 'Revision Requested', cls: 'chip-warning', Icon: RotateCcw },
  completed: { label: 'Completed', cls: 'chip-success', Icon: CheckCircle2 },
  blocked: { label: 'Blocked', cls: 'chip-danger', Icon: AlertTriangle },
  submitted: { label: 'Pending Review', cls: 'chip-violet', Icon: Eye },
  approved: { label: 'Approved', cls: 'chip-success', Icon: CheckCircle2 },
  draft: { label: 'Draft', cls: 'chip-neutral', Icon: CircleDot },
  pending_review: { label: 'Pending Review', cls: 'chip-violet', Icon: Eye },
  pending: { label: 'Pending', cls: 'chip-warning', Icon: Clock },
  active: { label: 'Active', cls: 'chip-success', Icon: CheckCircle2 },
  planned: { label: 'Planned', cls: 'chip-info', Icon: CircleDot },
  on_hold: { label: 'On Hold', cls: 'chip-warning', Icon: PauseCircle },
  archived: { label: 'Archived', cls: 'chip-neutral', Icon: PauseCircle },
  suspended: { label: 'Suspended', cls: 'chip-danger', Icon: ShieldAlert },
  deactivated: { label: 'Deactivated', cls: 'chip-neutral', Icon: PauseCircle },
  rejected: { label: 'Rejected', cls: 'chip-danger', Icon: AlertTriangle },
  inactive: { label: 'Inactive', cls: 'chip-neutral', Icon: PauseCircle },
};

const PRIORITY_MAP = {
  low: { label: 'Low', cls: 'chip-neutral' },
  medium: { label: 'Medium', cls: 'chip-info' },
  high: { label: 'High', cls: 'chip-warning' },
  urgent: { label: 'Urgent', cls: 'chip-danger' },
};

export function StatusChip({ status }) {
  const cfg = STATUS_MAP[status] || {
    label: String(status || 'Unknown'),
    cls: 'chip-neutral',
    Icon: CircleDot,
  };
  const Icon = cfg.Icon;
  return (
    <span className={`chip ${cfg.cls}`}>
      <Icon size={12} />
      {cfg.label}
    </span>
  );
}

export function PriorityChip({ priority }) {
  const cfg = PRIORITY_MAP[priority] || { label: priority || 'Medium', cls: 'chip-neutral' };
  return (
    <span className={`chip ${cfg.cls}`}>
      <Flag size={11} />
      {cfg.label}
    </span>
  );
}

export function AvatarInitials({ name = '?' }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <span className="avatar-circle" title={name}>
      {initials || '?'}
    </span>
  );
}
