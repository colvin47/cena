import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Trash2 } from "lucide-react";

type AccountDeletionDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmationText: string;
  onConfirmationTextChange: (value: string) => void;
  isPending: boolean;
  onConfirm: () => void;
};

export function AccountDeletionDialog({
  open,
  onOpenChange,
  confirmationText,
  onConfirmationTextChange,
  isPending,
  onConfirm,
}: AccountDeletionDialogProps) {
  const canConfirm = confirmationText.trim().toUpperCase() === "EXCLUIR" && !isPending;

  return (
    <AlertDialog
      open={open}
      onOpenChange={nextOpen => {
        if (!isPending || nextOpen) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent className="account-delete-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir sua conta do CENA?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="account-delete-copy">
              <p>Essa ação é permanente. Seu perfil, publicações e dados vinculados à conta serão removidos do CENA, e os arquivos enviados por você serão excluídos quando possível.</p>
              <p>Isso não apaga sua conta no provedor de login (como Manus, Google ou Apple). Se entrar novamente com o mesmo login, uma nova conta no CENA poderá ser criada.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="account-delete-label" htmlFor="account-delete-confirmation">Digite <strong>EXCLUIR</strong> para confirmar.</label>
        <input
          id="account-delete-confirmation"
          className="account-delete-input"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          value={confirmationText}
          onChange={event => onConfirmationTextChange(event.target.value.toUpperCase())}
          aria-label="Digite EXCLUIR para confirmar a exclusão da conta"
        />
        <AlertDialogFooter className="account-delete-actions">
          <AlertDialogCancel className="account-delete-cancel" disabled={isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="account-delete-confirm-button"
            disabled={!canConfirm}
            onClick={event => {
              event.preventDefault();
              if (canConfirm) onConfirm();
            }}
          >
            <Trash2 size={15} aria-hidden="true" />
            {isPending ? "Excluindo…" : "Excluir conta"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
