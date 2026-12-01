import type { ReactNode } from "react";
import { BooksIcon, HomeIcon, MenuIcon, ScanIcon } from "../../components/ui/icons";

export type TabKey = "home" | "scan" | "collection" | "more";

interface BottomTabsProps {
  active: TabKey | null;
  onSelect: (tab: TabKey) => void;
  collectionCount: number;
}

const TABS: Array<{ key: TabKey; label: string; icon: ReactNode }> = [
  { key: "home", label: "Accueil", icon: <HomeIcon /> },
  { key: "scan", label: "Scanner", icon: <ScanIcon /> },
  { key: "collection", label: "Collection", icon: <BooksIcon /> },
  { key: "more", label: "Plus", icon: <MenuIcon /> },
];

/**
 * Barre d'onglets du bas (téléphone, compte connecté). L'onglet actif porte
 * le signet rouge, comme un marque-page.
 */
export default function BottomTabs({ active, onSelect, collectionCount }: BottomTabsProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => {
          const isActive = active === tab.key;
          return (
            <li key={tab.key}>
              <button
                type="button"
                onClick={() => onSelect(tab.key)}
                aria-current={isActive ? "page" : undefined}
                className={`k-ui relative grid min-h-[58px] w-full content-center justify-items-center gap-0.5 font-ui text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink [&_svg]:size-[22px] ${
                  isActive ? "text-ink" : "text-ink-3 hover:text-ink"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 top-0 h-4 w-3 -translate-x-1/2 bg-accent [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)]"
                  />
                )}
                <span className="relative">
                  {tab.icon}
                  {tab.key === "collection" && collectionCount > 0 && (
                    <span className="absolute -right-3 -top-1.5 min-w-[18px] rounded-full bg-ink px-1 text-center text-[10px] font-bold leading-[17px] text-paper tabular-nums">
                      {collectionCount > 999 ? "999+" : collectionCount}
                    </span>
                  )}
                </span>
                {tab.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
