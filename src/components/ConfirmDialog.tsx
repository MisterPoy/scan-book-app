import Dialog from "./ui/Dialog";
import Button from "./ui/Button";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  isPending?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Confirmation d'une action destructrice (bouton rouge, Annuler à côté). */
export default function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirmer",
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={isOpen}
      onClose={onCancel}
      title={title}
      description={description}
      size="sm"
      busy={isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isPending}>
            Annuler
          </Button>
          <Button variant="danger" onClick={() => void onConfirm()} loading={isPending} loadingLabel="Traitement…">
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
