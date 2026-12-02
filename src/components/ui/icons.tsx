import type { ReactNode, SVGProps } from "react";

/** Pictogrammes de la refonte : trait de 1,75, coins arrondis, même famille partout. */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 22, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></Icon>
);
export const ScanIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3M8 8v8M11 8v8M14 8v8M17 8v8" /></Icon>
);
export const PlusIcon = (p: IconProps) => <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const CheckIcon = (p: IconProps) => <Icon strokeWidth={2.4} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>;
export const BackIcon = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M15 5.5 8.5 12l6.5 6.5" /></Icon>;
export const ChevronRightIcon = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m9 6 6 6-6 6" /></Icon>;
export const ChevronDownIcon = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m7 10 5 5 5-5" /></Icon>;
export const CloseIcon = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Icon>;
export const ShareIcon = (p: IconProps) => (
  <Icon {...p}><path d="M12 15V4M8 8l4-4 4 4M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13" /></Icon>
);
export const PencilIcon = (p: IconProps) => <Icon {...p}><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></Icon>;
export const HomeIcon = (p: IconProps) => <Icon {...p}><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z" /></Icon>;
export const BooksIcon = (p: IconProps) => <Icon {...p}><path d="M4.5 4.5h4v15h-4zM8.5 4.5h4v15h-4zM14 6l3.8-1 3.7 14.2-3.8 1z" /></Icon>;
export const MenuIcon = (p: IconProps) => <Icon {...p}><path d="M4 7h16M4 12h16M4 17h10" /></Icon>;
export const LibraryIcon = (p: IconProps) => <Icon {...p}><path d="M3 7.5h7l2 2h9V19H3z M3 7.5V5h6l2 2.5" /></Icon>;
export const GearIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3 1a7.5 7.5 0 0 0-2.6-1.5L14 2.6h-4l-.5 2.5a7.5 7.5 0 0 0-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-1a7.5 7.5 0 0 0 2.6 1.5l.5 2.5h4l.5-2.5a7.5 7.5 0 0 0 2.6-1.5l2.3 1 2-3.4z" /></Icon>
);
export const ShieldIcon = (p: IconProps) => <Icon {...p}><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6z" /></Icon>;
export const CameraIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></Icon>
);
export const LogoutIcon = (p: IconProps) => <Icon {...p}><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" /></Icon>;
export const CloudOffIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3 3l18 18M7 18h10.5M20.5 15.5A4 4 0 0 0 17 9.5a6 6 0 0 0-8.6-3.9M5.5 9.6A4.5 4.5 0 0 0 7 18" /></Icon>
);
export const TrashIcon = (p: IconProps) => <Icon {...p}><path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5" /></Icon>;
export const AlertIcon = (p: IconProps) => <Icon {...p}><path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.01" /></Icon>;
export const DownloadIcon = (p: IconProps) => <Icon {...p}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></Icon>;
export const BookmarkIcon = (p: IconProps) => <Icon {...p}><path d="M7 4h10v16l-5-4-5 4z" /></Icon>;
export const PhoneIcon = (p: IconProps) => <Icon {...p}><path d="M7.5 3h9v18h-9zM11 18h2" /></Icon>;
