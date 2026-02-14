import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

export interface ThemeColors {
  // Canvas
  canvasBg: string;

  // Text
  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  // Node backgrounds (Classic template)
  nodeFill: string;
  nodeStroke: string;

  // Overlays (buttons, dropdowns, sidebar)
  overlayBg: string;
  overlayBorder: string;
  overlayHover: string;
  overlayShadow: string;

  // Sidebar
  sidebarBg: string;
  sidebarBorder: string;
  sidebarItemHover: string;
  sidebarActiveItem: string;
  backdropColor: string;

  // Selection
  selectionFill: string;

  // Misc
  isDark: boolean;
}

const lightTheme: ThemeColors = {
  canvasBg: '#FAFAFA',
  textPrimary: '#333333',
  textSecondary: '#666666',
  textMuted: '#999999',
  nodeFill: '#FFFFFF',
  nodeStroke: 'rgba(0, 0, 0, 0.12)',
  overlayBg: 'rgba(255, 255, 255, 0.92)',
  overlayBorder: '1px solid rgba(0, 0, 0, 0.12)',
  overlayHover: 'rgba(0, 0, 0, 0.04)',
  overlayShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
  sidebarBg: '#FFFFFF',
  sidebarBorder: 'rgba(0, 0, 0, 0.1)',
  sidebarItemHover: 'rgba(0, 0, 0, 0.03)',
  sidebarActiveItem: 'rgba(74, 144, 217, 0.08)',
  backdropColor: 'rgba(0, 0, 0, 0.15)',
  selectionFill: 'rgba(74, 144, 217, 0.08)',
  isDark: false,
};

const darkTheme: ThemeColors = {
  canvasBg: '#1a1a2e',
  textPrimary: '#e0e0e0',
  textSecondary: '#a0a0a0',
  textMuted: '#707070',
  nodeFill: '#2a2a3e',
  nodeStroke: 'rgba(255, 255, 255, 0.12)',
  overlayBg: 'rgba(42, 42, 62, 0.95)',
  overlayBorder: '1px solid rgba(255, 255, 255, 0.12)',
  overlayHover: 'rgba(255, 255, 255, 0.06)',
  overlayShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
  sidebarBg: '#1e1e32',
  sidebarBorder: 'rgba(255, 255, 255, 0.08)',
  sidebarItemHover: 'rgba(255, 255, 255, 0.04)',
  sidebarActiveItem: 'rgba(74, 144, 217, 0.15)',
  backdropColor: 'rgba(0, 0, 0, 0.4)',
  selectionFill: 'rgba(74, 144, 217, 0.15)',
  isDark: true,
};

const ThemeContext = createContext<{
  theme: ThemeColors;
  toggleTheme: () => void;
}>({
  theme: lightTheme,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('mindmap-theme');
    return saved === 'dark';
  });

  useEffect(() => {
    localStorage.setItem('mindmap-theme', isDark ? 'dark' : 'light');
    document.body.style.backgroundColor = isDark ? '#1a1a2e' : '#ffffff';
  }, [isDark]);

  const theme = isDark ? darkTheme : lightTheme;
  const toggleTheme = () => setIsDark(!isDark);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
