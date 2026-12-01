import { useState, useCallback } from 'react';
import { fetchBookMetadata } from '../utils/bookApi';

interface UseImageRecoveryOptions {
  isbn?: string;
  customCoverUrl?: string;
  googleBooksUrl?: string;
  fallbackUrl?: string;
}

interface ImageRecoveryResult {
  currentSrc: string;
  isLoading: boolean;
  handleImageError: () => Promise<void>;
  retryAttempts: number;
}

/**
 * Hook pour gérer la récupération automatique des couvertures de livres
 * En cas d'erreur, tente plusieurs sources alternatives avant d'afficher le fallback
 */
export function useImageRecovery({
  isbn,
  customCoverUrl,
  googleBooksUrl,
  fallbackUrl = '/img/default-cover.png'
}: UseImageRecoveryOptions): ImageRecoveryResult {
  const [currentSrc, setCurrentSrc] = useState<string>(
    customCoverUrl || googleBooksUrl || (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : fallbackUrl)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [retryAttempts, setRetryAttempts] = useState(0);

  const handleImageError = useCallback(async () => {
    if (retryAttempts >= 3 || !isbn) {
      // Trop de tentatives ou pas d'ISBN -> fallback définitif
      setCurrentSrc(fallbackUrl);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setRetryAttempts(prev => prev + 1);

    try {
      // Tentative 1 : OpenLibrary (si pas déjà essayé)
      if (retryAttempts === 0) {
        const openLibUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;

        // Test si l'image charge
        const canLoad = await testImageLoad(openLibUrl);
        if (canLoad) {
          setCurrentSrc(openLibUrl);
          setIsLoading(false);
          return;
        }
      }

      // Tentative 2 : Google Books (si URL fournie et pas déjà utilisée)
      if (retryAttempts === 1 && googleBooksUrl && currentSrc !== googleBooksUrl) {
        const canLoad = await testImageLoad(googleBooksUrl);
        if (canLoad) {
          setCurrentSrc(googleBooksUrl);
          setIsLoading(false);
          return;
        }
      }

      // Tentative 3 : Re-fetch Google Books API (nouveau fetch)
      if (retryAttempts === 2) {
        const recoveredUrl = await fetchCatalogCover(isbn);
        if (recoveredUrl) {
          const canLoad = await testImageLoad(recoveredUrl);
          if (canLoad) {
            setCurrentSrc(recoveredUrl);
            setIsLoading(false);
            return;
          }
        }
      }

      // Toutes les tentatives ont échoué -> fallback
      setCurrentSrc(fallbackUrl);
    } catch {
      // Erreur silencieuse - logs disponibles en mode verbose DevTools
      console.debug('[useImageRecovery] Fallback après échec récupération, ISBN:', isbn);
      setCurrentSrc(fallbackUrl);
    } finally {
      setIsLoading(false);
    }
  }, [isbn, googleBooksUrl, fallbackUrl, retryAttempts, currentSrc]);

  return {
    currentSrc,
    isLoading,
    handleImageError,
    retryAttempts
  };
}

/**
 * Teste si une image peut être chargée
 */
function testImageLoad(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();

    img.onload = () => {
      // Vérifier que l'image n'est pas un pixel transparent
      if (img.width > 1 && img.height > 1) {
        resolve(true);
      } else {
        resolve(false);
      }
    };

    img.onerror = () => resolve(false);
    img.src = url;

    // Timeout après 5 secondes
    setTimeout(() => resolve(false), 5000);
  });
}

/**
 * Tente de récupérer une nouvelle URL via le moteur de catalogue commun.
 */
async function fetchCatalogCover(isbn: string): Promise<string | null> {
  try {
    const metadata = await fetchBookMetadata(isbn);
    return metadata?.thumbnail || null;
  } catch {
    console.debug('[fetchCatalogCover] Échec fetch pour ISBN:', isbn);
    return null;
  }
}
