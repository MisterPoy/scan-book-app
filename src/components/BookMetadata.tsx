import {
  Book,
  Books,
  Check,
  Circle,
  Clock,
  DeviceMobile,
  Headphones,
  X,
} from "phosphor-react";

export type ReadingStatus =
  | "lu"
  | "non_lu"
  | "a_lire"
  | "en_cours"
  | "abandonne";

export type BookType = "physique" | "numerique" | "audio";

const READING_STATUS_OPTIONS: Array<{
  value: ReadingStatus;
  label: string;
}> = [
  { value: "non_lu", label: "Non lu" },
  { value: "a_lire", label: "À lire" },
  { value: "en_cours", label: "En cours" },
  { value: "lu", label: "Lu" },
  { value: "abandonne", label: "Abandonné" },
];

const BOOK_TYPE_OPTIONS: Array<{ value: BookType; label: string }> = [
  { value: "physique", label: "Physique" },
  { value: "numerique", label: "Numérique" },
  { value: "audio", label: "Audio" },
];

const statusConfig = {
  lu: {
    icon: Check,
    label: "Lu",
  },
  non_lu: {
    icon: Circle,
    label: "Non lu",
  },
  a_lire: {
    icon: Book,
    label: "À lire",
  },
  en_cours: {
    icon: Clock,
    label: "En cours",
  },
  abandonne: {
    icon: X,
    label: "Abandonné",
  },
} satisfies Record<ReadingStatus, object>;

const typeConfig = {
  physique: {
    icon: Books,
    label: "Physique",
  },
  numerique: {
    icon: DeviceMobile,
    label: "Numérique",
  },
  audio: {
    icon: Headphones,
    label: "Audio",
  },
} satisfies Record<BookType, object>;

export function ReadingStatusBadge({
  status,
  compact = false,
}: {
  status: ReadingStatus;
  compact?: boolean;
}) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-rule bg-info px-2 py-1 font-ui text-xs font-semibold text-ink-2"
      title={config.label}
    >
      <Icon size={14} weight={status === "lu" ? "bold" : "regular"} />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>
        {config.label}
      </span>
    </span>
  );
}

export function BookTypeBadge({
  type,
  compact = false,
}: {
  type: BookType;
  compact?: boolean;
}) {
  const config = typeConfig[type];
  const Icon = config.icon;

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-rule bg-info px-2 py-1 font-ui text-xs font-semibold text-ink-2"
      title={config.label}
    >
      <Icon size={14} weight="regular" />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>
        {config.label}
      </span>
    </span>
  );
}

export function ReadingStatusField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: ReadingStatus;
  onChange: (value: ReadingStatus) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value as ReadingStatus)}
      className="kodeks-field"
    >
      {READING_STATUS_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function BookTypeField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: BookType;
  onChange: (value: BookType) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value as BookType)}
      className="kodeks-field"
    >
      {BOOK_TYPE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
