import { useEffect } from "react";

export const SITE_NAME = "ENR EĞİTİM";

/**
 * Tarayıcı sekmesi başlığını "<Sayfa> | ENR EĞİTİM" olarak ayarlar.
 * Başlık boşsa (ör. detay verisi henüz yüklenmediyse) yalnızca site adı gösterilir.
 */
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
  }, [title]);
}
