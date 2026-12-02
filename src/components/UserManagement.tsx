import { useMemo, useState } from "react";
import AdminScreen from "../features/admin/AdminScreen";
import { useUsers } from "../hooks/useUsers";
import type { UserWithStats } from "../types/user";
import Button, { Spinner } from "./ui/Button";
import Dialog from "./ui/Dialog";
import { Kicker, Notice } from "./ui/Display";
import { TextField } from "./ui/Field";

type ProviderFilter = "all" | "google" | "email";
type ActivityFilter = "all" | "active" | "inactive";

const ACTIVE_DAYS = 30;
const PROVIDER_ID: Record<Exclude<ProviderFilter, "all">, string> = { google: "google.com", email: "password" };

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

const isActive = (user: UserWithStats) => Date.now() - new Date(user.lastLoginAt).getTime() <= ACTIVE_DAYS * 86_400_000;

const hasProvider = (user: UserWithStats, providerId: string) => user.providerData.some((p) => p.providerId === providerId);

function Avatar({ user, size = 40 }: { user: UserWithStats; size?: number }) {
  const initial = user.displayName?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || "?";
  return user.photoURL ? (
    <img src={user.photoURL} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-ink/10 font-display text-ink"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initial}
    </span>
  );
}

function ProviderTags({ user }: { user: UserWithStats }) {
  return (
    <span className="flex flex-wrap gap-1">
      {hasProvider(user, "google.com") && (
        <span className="rounded-full border border-rule px-2 py-0.5 font-ui text-[11.5px] font-medium text-ink-2">Google</span>
      )}
      {hasProvider(user, "password") && (
        <span className="rounded-full border border-rule px-2 py-0.5 font-ui text-[11.5px] font-medium text-ink-2">E-mail</span>
      )}
    </span>
  );
}

function Stat({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="rounded-[14px] border border-rule bg-surface p-4">
      <Kicker>{label}</Kicker>
      <p className="mt-2 font-text text-[2rem] font-medium leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-1.5 font-ui text-xs text-ink-3">{detail}</p>
    </div>
  );
}

/** Barre de répartition simple, lisible dans les deux thèmes. */
function Split({ title, parts }: { title: string; parts: { label: string; value: number }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="rounded-[14px] border border-rule bg-surface p-4">
      <Kicker>{title}</Kicker>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-ink/[0.08]" aria-hidden="true">
        {parts.map((part, index) => (
          <span
            key={part.label}
            className={index === 0 ? "bg-ink" : "bg-ink/35"}
            style={{ width: `${percent(part.value, total)}%` }}
          />
        ))}
      </div>
      <ul className="mt-3 grid gap-1 font-ui text-[13px] text-ink-2">
        {parts.map((part, index) => (
          <li key={part.label} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-2.5 rounded-full ${index === 0 ? "bg-ink" : "bg-ink/35"}`} />
            <span className="flex-1">{part.label}</span>
            <span className="tabular-nums text-ink">
              {part.value} · {percent(part.value, total)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FilterChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2">
        <Kicker>{label}</Kicker>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`k-ui min-h-10 rounded-full border px-3.5 font-ui text-[13.5px] font-medium transition-colors ${
              value === option.value ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Gestion des comptes (administrateurs uniquement) : chiffres, recherche, fiches. */
export function UserManagement({ onClose }: { onClose: () => void }) {
  const { users, overview, loading, error, refresh } = useUsers();
  const [searchQuery, setSearchQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>("all");
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [selectedUser, setSelectedUser] = useState<UserWithStats | null>(null);

  // Les trois critères se cumulent.
  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return users.filter(
      (user) =>
        (providerFilter === "all" || hasProvider(user, PROVIDER_ID[providerFilter])) &&
        (activityFilter === "all" || isActive(user) === (activityFilter === "active")) &&
        (!query || user.email?.toLowerCase().includes(query) || user.displayName?.toLowerCase().includes(query)),
    );
  }, [users, searchQuery, providerFilter, activityFilter]);

  return (
    <AdminScreen
      title="Utilisateurs"
      onClose={onClose}
      action={
        <Button variant="secondary" size="sm" onClick={refresh} disabled={loading}>
          Rafraîchir
        </Button>
      }
    >
      {loading ? (
        <div className="grid justify-items-center gap-3 py-20 text-ink-2" role="status">
          <Spinner />
          <p className="font-ui text-sm">Chargement des comptes…</p>
        </div>
      ) : error ? (
        <div className="grid max-w-md gap-4">
          <Notice tone="error">{error}</Notice>
          <div>
            <Button onClick={refresh}>Réessayer</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-8">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Chiffres clés">
            <Stat label="Comptes" value={overview.totalUsers} detail={`${overview.newUsersThisWeek} nouveaux cette semaine`} />
            <Stat label="Actifs" value={overview.activeUsers} detail={`Connectés depuis ${ACTIVE_DAYS} jours`} />
            <Stat label="Google" value={overview.googleUsers} detail={`${percent(overview.googleUsers, overview.totalUsers)} % du total`} />
            <Stat label="E-mail" value={overview.emailUsers} detail={`${percent(overview.emailUsers, overview.totalUsers)} % du total`} />
          </section>

          <section className="grid gap-3 md:grid-cols-2" aria-label="Répartitions">
            <Split
              title="Méthode de connexion"
              parts={[
                { label: "Google", value: overview.googleUsers },
                { label: "E-mail et mot de passe", value: overview.emailUsers },
              ]}
            />
            <Split
              title={`Activité sur ${ACTIVE_DAYS} jours`}
              parts={[
                { label: "Actifs", value: overview.activeUsers },
                { label: "Inactifs", value: Math.max(0, overview.totalUsers - overview.activeUsers) },
              ]}
            />
          </section>

          <section className="grid gap-4" aria-label="Liste des comptes">
            <div className="grid gap-4 md:grid-cols-[1.2fr_1fr_1fr] md:items-end">
              <TextField
                label="Rechercher"
                type="search"
                placeholder="E-mail ou nom"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
              <FilterChips
                label="Connexion"
                value={providerFilter}
                onChange={setProviderFilter}
                options={[
                  { value: "all", label: "Toutes" },
                  { value: "google", label: "Google" },
                  { value: "email", label: "E-mail" },
                ]}
              />
              <FilterChips
                label="Activité"
                value={activityFilter}
                onChange={setActivityFilter}
                options={[
                  { value: "all", label: "Tous" },
                  { value: "active", label: "Actifs" },
                  { value: "inactive", label: "Inactifs" },
                ]}
              />
            </div>
            <p className="font-ui text-[13px] text-ink-3" role="status">
              {filteredUsers.length} compte{filteredUsers.length > 1 ? "s" : ""}
            </p>

            {filteredUsers.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-rule px-4 py-10 text-center font-text text-ink-2">
                Aucun compte ne correspond.
              </p>
            ) : (
              <ul className="grid divide-y divide-rule border-y border-rule">
                {filteredUsers.map((user) => (
                  <li key={user.uid}>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(user)}
                      className="k-ui grid w-full grid-cols-[40px_1fr_auto] items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-ink/[0.04] focus-visible:outline-2 focus-visible:outline-ink md:grid-cols-[40px_1.4fr_auto_5rem_5rem_11rem]"
                    >
                      <Avatar user={user} />
                      <span className="min-w-0">
                        <span className="block truncate font-ui text-[14.5px] font-semibold text-ink">{user.displayName || "Sans nom"}</span>
                        <span className="block truncate font-ui text-[13px] text-ink-2">{user.email}</span>
                      </span>
                      <span className="hidden md:block">
                        <ProviderTags user={user} />
                      </span>
                      <span className="hidden font-ui text-[13px] tabular-nums text-ink-2 md:block">{user.stats.totalBooks} livres</span>
                      <span className="hidden font-ui text-[13px] tabular-nums text-ink-2 md:block">{user.stats.totalLibraries} biblio.</span>
                      <span className="font-ui text-xs text-ink-3 md:text-[13px]">
                        <span className="md:hidden">{user.stats.totalBooks} livres</span>
                        <span className="hidden md:inline">{formatDate(user.lastLoginAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <Dialog
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={selectedUser?.displayName || "Sans nom"}
        description={selectedUser?.email}
        footer={<Button onClick={() => setSelectedUser(null)}>Fermer</Button>}
      >
        {selectedUser && (
          <div className="grid gap-5">
            <div className="flex items-center gap-4">
              <Avatar user={selectedUser} size={56} />
              <ProviderTags user={selectedUser} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 font-ui text-[13.5px]">
              {[
                ["Livres", String(selectedUser.stats.totalBooks)],
                ["Bibliothèques", String(selectedUser.stats.totalLibraries)],
                ["Compte créé le", formatDate(selectedUser.createdAt)],
                ["Dernière connexion", formatDate(selectedUser.lastLoginAt)],
                ["Adresse e-mail", selectedUser.emailVerified ? "Vérifiée" : "Non vérifiée"],
                ...(selectedUser.stats.lastActivity ? [["Dernière activité", formatDate(selectedUser.stats.lastActivity)]] : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-ink-3">{label}</dt>
                  <dd className="mt-0.5 text-ink">{value}</dd>
                </div>
              ))}
              <div className="col-span-2">
                <dt className="text-ink-3">Identifiant</dt>
                <dd className="mt-0.5 break-all font-mono text-[12.5px] text-ink">{selectedUser.uid}</dd>
              </div>
            </dl>
          </div>
        )}
      </Dialog>
    </AdminScreen>
  );
}
