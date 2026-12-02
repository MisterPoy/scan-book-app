import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import AdminScreen from "../features/admin/AdminScreen";
import type { Announcement, CreateAnnouncementData } from "../types/announcement";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAllAnnouncements,
  toggleAnnouncementStatus,
  updateAnnouncement,
} from "../services/announcements";
import { AnnouncementIcon } from "./announcementTone";
import Button, { IconButton, Spinner } from "./ui/Button";
import Dialog from "./ui/Dialog";
import { EmptyState, Kicker, Notice } from "./ui/Display";
import { TextAreaField, TextField } from "./ui/Field";
import { PencilIcon, PlusIcon, TrashIcon } from "./ui/icons";

interface AnnouncementManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

type Option<T extends string> = { value: T; label: string };

const TYPES: Option<Announcement["type"]>[] = [
  { value: "info", label: "Information" },
  { value: "success", label: "Bonne nouvelle" },
  { value: "warning", label: "Avertissement" },
  { value: "error", label: "Incident" },
];
const DISPLAY_MODES: Option<Announcement["displayMode"]>[] = [
  { value: "banner", label: "Bandeau" },
  { value: "modal", label: "Fenêtre" },
  { value: "both", label: "Les deux" },
];
const PRIORITIES: Option<Announcement["priority"]>[] = [
  { value: "low", label: "Faible" },
  { value: "medium", label: "Moyenne" },
  { value: "high", label: "Élevée" },
];
const AUDIENCES: Option<NonNullable<Announcement["targetAudience"]>>[] = [
  { value: "all", label: "Tout le monde" },
  { value: "admins", label: "Administrateurs" },
];

const EMPTY_FORM: CreateAnnouncementData = {
  title: "",
  message: "",
  type: "info",
  displayMode: "banner",
  priority: "medium",
  targetAudience: "all",
};

const labelOf = <T extends string>(options: Option<T>[], value: T | undefined) =>
  options.find((option) => option.value === value)?.label ?? value ?? "";

/** Date ISO vers la valeur d'un champ date et heure, en heure locale. */
const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

function ChoiceChips<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T | undefined;
  options: Option<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2">
        <Kicker>{legend}</Kicker>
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

/** Annonces affichées aux lecteurs (administrateurs uniquement). */
export default function AnnouncementManager({ isOpen, onClose }: AnnouncementManagerProps) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [formData, setFormData] = useState<CreateAnnouncementData>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; message?: string }>({});
  const [pendingDeletion, setPendingDeletion] = useState<Announcement | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      setAnnouncements(await getAllAnnouncements());
    } catch (error) {
      console.error("Erreur chargement annonces:", error);
      setNotice("Les annonces n'ont pas pu être chargées.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) void loadAnnouncements();
  }, [isOpen, loadAnnouncements]);

  const update = (patch: Partial<CreateAnnouncementData>) => setFormData((current) => ({ ...current, ...patch }));

  const openCreate = () => {
    setEditing(null);
    setFormData(EMPTY_FORM);
    setFieldErrors({});
    setNotice(null);
    setFormOpen(true);
  };

  const openEdit = (announcement: Announcement) => {
    setEditing(announcement);
    setFormData({
      title: announcement.title,
      message: announcement.message,
      type: announcement.type,
      displayMode: announcement.displayMode,
      priority: announcement.priority,
      targetAudience: announcement.targetAudience || "all",
      targetUserIds: announcement.targetUserIds,
      expiresAt: announcement.expiresAt,
    });
    setFieldErrors({});
    setNotice(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const data = { ...formData, title: formData.title.trim(), message: formData.message.trim() };
    const errors = {
      title: data.title ? undefined : "Donnez un titre à l'annonce.",
      message: data.message ? undefined : "Écrivez le message.",
    };
    setFormData(data);
    setFieldErrors(errors);
    const firstInvalid = errors.title ? titleRef.current : errors.message ? messageRef.current : null;
    if (firstInvalid) {
      firstInvalid.focus();
      firstInvalid.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      if (editing) await updateAnnouncement(editing.id, data);
      else await createAnnouncement(data);
      closeForm();
      await loadAnnouncements();
    } catch (error) {
      console.error("Erreur sauvegarde annonce:", error);
      setNotice("L'annonce n'a pas pu être enregistrée.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (announcement: Announcement) => {
    setNotice(null);
    try {
      await toggleAnnouncementStatus(announcement.id, !announcement.isActive);
      await loadAnnouncements();
    } catch (error) {
      console.error("Erreur changement statut:", error);
      setNotice("Le statut de l'annonce n'a pas pu être modifié.");
    }
  };

  const handleDelete = async () => {
    if (!pendingDeletion) return;
    setSaving(true);
    try {
      await deleteAnnouncement(pendingDeletion.id);
      setPendingDeletion(null);
      await loadAnnouncements();
    } catch (error) {
      console.error("Erreur suppression annonce:", error);
      setNotice("L'annonce n'a pas pu être supprimée.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AdminScreen
      title="Annonces"
      onClose={onClose}
      action={
        <Button size="sm" icon={<PlusIcon />} onClick={openCreate}>
          Nouvelle
        </Button>
      }
    >
      <div className="grid gap-5">
        {notice && !formOpen && <Notice tone="error">{notice}</Notice>}

        {loading && announcements.length === 0 ? (
          <div className="grid justify-items-center gap-3 py-20 text-ink-2" role="status">
            <Spinner />
            <p className="font-ui text-sm">Chargement des annonces…</p>
          </div>
        ) : announcements.length === 0 && notice ? null : announcements.length === 0 ? (
          <EmptyState
            title="Aucune annonce"
            action={
              <Button icon={<PlusIcon />} onClick={openCreate}>
                Écrire une annonce
              </Button>
            }
          >
            Une annonce s'affiche en bandeau ou en fenêtre pour prévenir les lecteurs d'une nouveauté ou d'un incident.
          </EmptyState>
        ) : (
          <ul className="grid gap-3">
            {announcements.map((announcement) => (
              <li
                key={announcement.id}
                className={`grid gap-3 rounded-[14px] border border-rule bg-surface p-4 ${announcement.isActive ? "" : "opacity-65"}`}
              >
                <div className="flex items-start gap-3">
                  <AnnouncementIcon
                    type={announcement.type}
                    className={`mt-0.5 size-5 shrink-0 ${announcement.type === "error" ? "text-danger" : "text-ink"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[19px] leading-tight text-ink">{announcement.title}</p>
                    <p className="mt-1 whitespace-pre-line font-text text-[14.5px] text-ink-2">{announcement.message}</p>
                  </div>
                  <div className="-mr-2 -mt-1 flex shrink-0">
                    <IconButton label={`Modifier « ${announcement.title} »`} onClick={() => openEdit(announcement)}>
                      <PencilIcon />
                    </IconButton>
                    <IconButton label={`Supprimer « ${announcement.title} »`} onClick={() => setPendingDeletion(announcement)}>
                      <TrashIcon />
                    </IconButton>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-rule pt-3 font-ui text-xs text-ink-3">
                  <span>{labelOf(TYPES, announcement.type)}</span>
                  <span>{labelOf(DISPLAY_MODES, announcement.displayMode)}</span>
                  <span>Priorité {labelOf(PRIORITIES, announcement.priority).toLowerCase()}</span>
                  <span>{labelOf(AUDIENCES, announcement.targetAudience || "all")}</span>
                  <span>Créée le {shortDate(announcement.createdAt)}</span>
                  {announcement.expiresAt && <span>Expire le {shortDate(announcement.expiresAt)}</span>}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={announcement.isActive}
                    onClick={() => handleToggle(announcement)}
                    className="k-ui ml-auto inline-flex min-h-10 items-center gap-2 rounded-full px-2 font-ui text-[13px] font-semibold text-ink transition-colors hover:bg-ink/[0.06]"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative h-5 w-9 rounded-full transition-colors ${announcement.isActive ? "bg-ink" : "bg-ink/20"}`}
                    >
                      <span
                        className={`absolute top-0.5 size-4 rounded-full bg-paper transition-[left] ${announcement.isActive ? "left-[18px]" : "left-0.5"}`}
                      />
                    </span>
                    {announcement.isActive ? "En ligne" : "Masquée"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog
        open={formOpen}
        onClose={closeForm}
        busy={saving}
        title={editing ? "Modifier l'annonce" : "Nouvelle annonce"}
        footer={
          <>
            <Button variant="ghost" onClick={closeForm} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" form="announcement-form" loading={saving} loadingLabel="Enregistrement…">
              {editing ? "Enregistrer" : "Publier"}
            </Button>
          </>
        }
      >
        <form id="announcement-form" noValidate onSubmit={handleSubmit} className="grid gap-5">
          {notice && <Notice tone="error">{notice}</Notice>}
          <TextField
            ref={titleRef}
            label="Titre"
            required
            maxLength={120}
            value={formData.title}
            error={fieldErrors.title}
            onChange={(event) => update({ title: event.target.value })}
          />
          <TextAreaField
            ref={messageRef}
            label="Message"
            required
            rows={4}
            value={formData.message}
            error={fieldErrors.message}
            onChange={(event) => update({ message: event.target.value })}
          />
          <ChoiceChips legend="Nature" value={formData.type} options={TYPES} onChange={(type) => update({ type })} />
          <ChoiceChips
            legend="Affichage"
            value={formData.displayMode}
            options={DISPLAY_MODES}
            onChange={(displayMode) => update({ displayMode })}
          />
          <ChoiceChips legend="Priorité" value={formData.priority} options={PRIORITIES} onChange={(priority) => update({ priority })} />
          <ChoiceChips
            legend="Destinataires"
            value={formData.targetAudience}
            options={AUDIENCES}
            onChange={(targetAudience) => update({ targetAudience })}
          />
          <TextField
            label="Fin d'affichage"
            hint="Facultatif. Sans date, l'annonce reste jusqu'à ce que vous la masquiez."
            type="datetime-local"
            value={toLocalInput(formData.expiresAt)}
            onChange={(event) => update({ expiresAt: event.target.value ? new Date(event.target.value).toISOString() : undefined })}
          />
        </form>
      </Dialog>

      <Dialog
        open={pendingDeletion !== null}
        onClose={() => setPendingDeletion(null)}
        busy={saving}
        size="sm"
        title="Supprimer cette annonce ?"
        description={pendingDeletion ? `« ${pendingDeletion.title} » sera supprimée définitivement.` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDeletion(null)} disabled={saving}>
              Annuler
            </Button>
            <Button variant="danger" loading={saving} loadingLabel="Suppression…" onClick={handleDelete}>
              Supprimer
            </Button>
          </>
        }
      />
    </AdminScreen>
  );
}
