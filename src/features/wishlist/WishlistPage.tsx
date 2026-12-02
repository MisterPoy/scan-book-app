import { Illustration, SceneEmptyWishlist } from "../../illustrations/scenes";
import { useState } from "react";
import BookCover from "../../components/BookCover";
import Button, { IconButton } from "../../components/ui/Button";
import { EmptyState, Kicker, Notice, SeriesLabel } from "../../components/ui/Display";
import { CloseIcon, PlusIcon, SearchIcon } from "../../components/ui/icons";
import type { WishBook } from "../../services/wishlist";
import { yearOf } from "../../utils/searchQuery";

interface WishlistPageProps {
  books: WishBook[];
  loading: boolean;
  error: string | null;
  shareLink: string | null;
  sharing: boolean;
  onShare: () => void;
  onUnshare: () => void;
  onRemove: (isbn: string) => void;
  onMoveToCollection: (book: WishBook) => void;
  onOpen: (book: WishBook) => void;
  onSearch: () => void;
}

/** Liste d'envies : privée, partageable par un lien en lecture seule. */
export default function WishlistPage(props: WishlistPageProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!props.shareLink) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Ma liste d'envies Kodeks", url: props.shareLink });
        return;
      }
      await navigator.clipboard.writeText(props.shareLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Partage annulé : rien à signaler.
    }
  };

  return (
    <div className="mx-auto max-w-2xl pt-5">
      <Kicker>
        {props.books.length} livre{props.books.length > 1 ? "s" : ""} · {props.shareLink ? "partagée par lien" : "privée"}
      </Kicker>
      <h1 className="mt-2 font-display text-[2.6rem] leading-none tracking-[-0.02em] text-ink">Liste d'envies</h1>

      <section className="mt-5 grid gap-3 rounded-[14px] border border-rule bg-surface p-4" aria-label="Partage">
        {props.shareLink ? (
          <>
            <p className="font-text text-[15px] text-ink-2">
              Toute personne qui a le lien voit cette liste (titres seulement), sans pouvoir la modifier.
            </p>
            <p className="break-all rounded-[10px] border border-rule bg-raised px-3 py-2 font-ui text-[13px] text-ink">{props.shareLink}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copy}>
                {copied ? "Lien copié" : "Partager le lien"}
              </Button>
              <Button variant="ghost" loading={props.sharing} onClick={props.onUnshare}>
                Ne plus partager
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="font-text text-[15px] text-ink-2">
              Votre liste est privée. Pour un anniversaire ou Noël, créez un lien à envoyer à vos proches.
            </p>
            <div>
              <Button variant="secondary" loading={props.sharing} disabled={!props.books.length} onClick={props.onShare}>
                Créer un lien de partage
              </Button>
            </div>
          </>
        )}
      </section>

      {props.error && (
        <div className="mt-4">
          <Notice tone="error">{props.error}</Notice>
        </div>
      )}

      {props.loading ? (
        <p className="py-12 text-center font-ui text-sm text-ink-3" role="status">
          Chargement de votre liste…
        </p>
      ) : props.books.length === 0 ? (
        <EmptyState
          illustration={
            <Illustration>
              <SceneEmptyWishlist />
            </Illustration>
          }
          title="Aucune envie pour l'instant"
          action={
            <Button icon={<SearchIcon />} onClick={props.onSearch}>
              Chercher un livre
            </Button>
          }
        >
          Cherchez un livre, puis touchez le marque-page « Envie » sur sa fiche ou dans les résultats. En librairie : Scanner, puis « Je l'ai déjà ? ».
        </EmptyState>
      ) : (
        <ul className="mt-6 border-t border-ink">
          {props.books.map((book) => (
            <li key={book.isbn} className="grid grid-cols-[52px_1fr_auto] items-center gap-3 border-b border-rule py-3">
              <button type="button" onClick={() => props.onOpen(book)} className="k-ui rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" aria-label={`Ouvrir ${book.title}`}>
                <BookCover title={book.title} authors={book.authors} isbn={book.isbn} customCoverUrl={book.coverUrl} className="w-[52px] rounded-[2px_4px_4px_2px] shadow-cover" />
              </button>
              <div className="min-w-0">
                <button type="button" onClick={() => props.onOpen(book)} className="k-ui block text-left font-display text-[17px] leading-tight text-ink hover:underline">
                  {book.title}
                </button>
                <p className="truncate font-text text-[13.5px] text-ink-2">{book.authors.join(", ")}</p>
                <p className="font-ui text-xs text-ink-3">{[book.publisher, yearOf(book.publishedDate)].filter(Boolean).join(" · ")}</p>
                {(book.series || book.volume) && <SeriesLabel series={book.series} volume={book.volume} />}
                <Button variant="link" size="sm" icon={<PlusIcon />} onClick={() => props.onMoveToCollection(book)} className="!min-h-9 text-[13px]">
                  Je l'ai : dans ma collection
                </Button>
              </div>
              <IconButton label={`Retirer ${book.title} de la liste`} onClick={() => props.onRemove(book.isbn)}>
                <CloseIcon />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
