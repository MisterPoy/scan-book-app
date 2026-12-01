import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import BookCover from "../components/BookCover";
import { KodeksBrand } from "../components/brand/KodeksLogo";
import { EmptyState, Kicker, SeriesLabel } from "../components/ui/Display";
import Footer from "../components/Footer";
import { readSharedWishlist, type SharedWishlist as SharedList } from "../services/wishlist";
import { yearOf } from "../utils/searchQuery";

/** Liste d'envies partagée par lien : lecture seule, sans compte. */
export default function SharedWishlist() {
  const { token = "" } = useParams();
  const [list, setList] = useState<SharedList | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    readSharedWishlist(token)
      .then((result) => {
        if (cancelled) return;
        setList(result);
        setState(result ? "ready" : "missing");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="min-h-dvh bg-paper font-text text-ink">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
          <Link to="/" className="k-ui rounded-[10px] p-1 hover:bg-ink/[0.06]" aria-label="Kodeks, accueil">
            <KodeksBrand />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-10 pt-6">
        {state === "loading" ? (
          <p className="py-16 text-center font-ui text-sm text-ink-3" role="status">
            Chargement de la liste…
          </p>
        ) : state !== "ready" || !list ? (
          <EmptyState
            title={state === "missing" ? "Cette liste n'est plus partagée" : "Liste indisponible"}
            action={
              <Link to="/" className="k-ui inline-flex min-h-12 items-center rounded-[10px] border border-ink px-5 font-ui font-semibold text-ink hover:bg-ink hover:text-paper">
                Découvrir Kodeks
              </Link>
            }
          >
            {state === "missing" ? "Son propriétaire a retiré le lien, ou l'adresse est incomplète." : "Vérifiez votre connexion puis rechargez la page."}
          </EmptyState>
        ) : (
          <>
            <Kicker>Liste d'envies partagée</Kicker>
            <h1 className="mt-2 font-display text-[2.4rem] leading-[1.05] tracking-[-0.02em]">Les envies de {list.ownerName}</h1>
            <p className="mt-2 font-text text-[15px] text-ink-2">
              {list.books.length} livre{list.books.length > 1 ? "s" : ""} · mise à jour le {new Date(list.updatedAt).toLocaleDateString("fr-FR")}
            </p>
            <ul className="mt-6 border-t border-ink">
              {list.books.map((book) => (
                <li key={book.isbn} className="grid grid-cols-[56px_1fr] items-center gap-3 border-b border-rule py-3">
                  <BookCover title={book.title} authors={book.authors} isbn={book.isbn} customCoverUrl={book.coverUrl} className="w-14 rounded-[2px_4px_4px_2px] shadow-cover" />
                  <div className="min-w-0">
                    <p className="font-display text-[17px] leading-tight">{book.title}</p>
                    <p className="font-text text-[13.5px] text-ink-2">{book.authors.join(", ")}</p>
                    <p className="font-ui text-xs text-ink-3">
                      {[book.publisher, yearOf(book.publishedDate), `ISBN ${book.isbn}`].filter(Boolean).join(" · ")}
                    </p>
                    {(book.series || book.volume) && <SeriesLabel series={book.series} volume={book.volume} />}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
