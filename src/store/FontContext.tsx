import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

export interface FontOption {
  name: string;
  family: string;
  isGoogle: boolean;
}

export const FONT_OPTIONS: FontOption[] = [
  { name: 'System UI', family: 'system-ui, -apple-system, sans-serif', isGoogle: false },
  { name: 'Inter', family: '"Inter", sans-serif', isGoogle: true },
  { name: 'IBM Plex Sans', family: '"IBM Plex Sans", sans-serif', isGoogle: true },
  { name: 'Nunito', family: '"Nunito", sans-serif', isGoogle: true },
  { name: 'Space Grotesk', family: '"Space Grotesk", sans-serif', isGoogle: true },
  { name: 'JetBrains Mono', family: '"JetBrains Mono", monospace', isGoogle: true },
  { name: 'Fira Code', family: '"Fira Code", monospace', isGoogle: true },
  { name: 'Playfair Display', family: '"Playfair Display", serif', isGoogle: true },
  { name: 'Caveat', family: '"Caveat", cursive', isGoogle: true },
  { name: 'Chakra Petch', family: '"Chakra Petch", sans-serif', isGoogle: true },
];

const STORAGE_KEY = 'mindmap-font';
const DEFAULT_FONT = 'system-ui';

function loadGoogleFont(fontName: string) {
  const linkId = `google-font-${fontName.replace(/\s+/g, '-')}`;
  if (document.getElementById(linkId)) return;
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:wght@400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

const FontContext = createContext<{
  fontFamily: string;
  fontName: string;
  setFont: (name: string) => void;
}>({
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontName: DEFAULT_FONT,
  setFont: () => {},
});

export function FontProvider({ children }: { children: ReactNode }) {
  const [fontName, setFontName] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_FONT;
  });

  const fontOption = FONT_OPTIONS.find(f => f.name === fontName) || FONT_OPTIONS[0];

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, fontName);
    if (fontOption.isGoogle) {
      loadGoogleFont(fontOption.name);
    }
  }, [fontName, fontOption]);

  const setFont = (name: string) => {
    setFontName(name);
  };

  return (
    <FontContext.Provider value={{ fontFamily: fontOption.family, fontName: fontOption.name, setFont }}>
      {children}
    </FontContext.Provider>
  );
}

export function useFont() {
  return useContext(FontContext);
}
