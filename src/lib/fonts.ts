import { useEffect } from 'react';

export const FONT_MAP: Record<string, { family: string; css: string }> = {
  cormorant: { family: "'Cormorant Garamond', serif", css: 'Cormorant+Garamond:wght@500;600' },
  playfair: { family: "'Playfair Display', serif", css: 'Playfair+Display:wght@500;600' },
  dm_serif: { family: "'DM Serif Display', serif", css: 'DM+Serif+Display' },
  fraunces: { family: "'Fraunces', serif", css: 'Fraunces:opsz,wght@9..144,500' },
  anton: { family: "'Anton', sans-serif", css: 'Anton' },
  bebas: { family: "'Bebas Neue', sans-serif", css: 'Bebas+Neue' },
  archivo_black: { family: "'Archivo Black', sans-serif", css: 'Archivo+Black' },
  syne: { family: "'Syne', sans-serif", css: 'Syne:wght@600;800' },
  unbounded: { family: "'Unbounded', sans-serif", css: 'Unbounded:wght@500;700' },
  inter: { family: "'Inter', sans-serif", css: 'Inter:wght@400;500;600' },
  manrope: { family: "'Manrope', sans-serif", css: 'Manrope:wght@400;500;600' },
  space_grotesk: { family: "'Space Grotesk', sans-serif", css: 'Space+Grotesk:wght@400;500;600' },
  lora: { family: "'Lora', serif", css: 'Lora:wght@400;500' },
  dm_sans: { family: "'DM Sans', sans-serif", css: 'DM+Sans:wght@400;500' },
  work_sans: { family: "'Work Sans', sans-serif", css: 'Work+Sans:wght@400;500' },
};

export function useFonts(keys: string[]) {
  useEffect(() => {
    const families = keys.map((k) => FONT_MAP[k]?.css).filter(Boolean).join('&family=');
    if (!families) return;
    const id = `sf-fonts-${families}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id; link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${families}&display=swap`;
    document.head.appendChild(link);
  }, [keys.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E\")";
