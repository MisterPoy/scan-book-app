import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import App from "./App.tsx";
import ScrollManager from "./components/ScrollManager";
import MentionsLegales from "./pages/MentionsLegales.tsx";
import Confidentialite from "./pages/Confidentialite.tsx";
import SharedWishlist from "./pages/SharedWishlist.tsx";

// Atelier des composants : servi seulement en développement.
const Atelier = import.meta.env.DEV ? lazy(() => import("./pages/Atelier.tsx")) : null;
const AtelierCollection = import.meta.env.DEV ? lazy(() => import("./pages/AtelierCollection.tsx")) : null;
const AtelierEcrans = import.meta.env.DEV ? lazy(() => import("./pages/AtelierEcrans.tsx")) : null;
const AtelierIllustrations = import.meta.env.DEV ? lazy(() => import("./pages/AtelierIllustrations.tsx")) : null;

/**
 * Pages de Kodeks. La refonte ajoute les écrans un à un (accueil, recherche,
 * fiche, collection…) ; en attendant, tout le reste passe par App.
 */
export default function AppRoutes() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <Routes>
        <Route path="/mentions-legales" element={<MentionsLegales />} />
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/envies/partage/:token" element={<SharedWishlist />} />
        {Atelier && (
          <Route
            path="/atelier"
            element={
              <Suspense fallback={null}>
                <Atelier />
              </Suspense>
            }
          />
        )}
        {AtelierCollection && (
          <Route
            path="/atelier/collection"
            element={
              <Suspense fallback={null}>
                <AtelierCollection />
              </Suspense>
            }
          />
        )}
        {AtelierEcrans && (
          <Route
            path="/atelier/ecrans"
            element={
              <Suspense fallback={null}>
                <AtelierEcrans />
              </Suspense>
            }
          />
        )}
        {AtelierIllustrations && (
          <Route
            path="/atelier/illustrations"
            element={
              <Suspense fallback={null}>
                <AtelierIllustrations />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<App />} />
      </Routes>
    </BrowserRouter>
  );
}
