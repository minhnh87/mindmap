import { useState, useEffect } from 'react';
import { useMindmap } from '../store/MindmapContext';
import { useTheme } from '../store/ThemeContext';

export function ExportButton() {
  const { state } = useMindmap();
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-export-button]')) setIsOpen(false);
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [isOpen]);

  function handleExportJSON() {
    const data = {
      nodes: state.nodes,
      rootId: state.rootId,
      layoutTemplate: state.layoutTemplate,
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.mindmapName || 'mindmap'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsOpen(false);
  }

  function handleExportPNG(transparent: boolean) {
    const svgEl = document.querySelector('svg');
    if (!svgEl) return;

    // Clone the SVG to avoid modifying the live DOM
    const cloned = svgEl.cloneNode(true) as SVGSVGElement;

    // Find the main group with transform
    const g = cloned.querySelector('g');
    if (!g) return;

    // Get the bounding box from the original SVG's group content
    const originalG = svgEl.querySelector('g');
    if (!originalG) return;
    const bbox = originalG.getBBox();

    // Add padding around content
    const padding = 40;
    const exportWidth = bbox.width + padding * 2;
    const exportHeight = bbox.height + padding * 2;

    // Set viewBox to frame the content (removes dependency on pan/zoom)
    cloned.setAttribute('viewBox', `${bbox.x - padding} ${bbox.y - padding} ${exportWidth} ${exportHeight}`);
    cloned.setAttribute('width', String(Math.ceil(exportWidth)));
    cloned.setAttribute('height', String(Math.ceil(exportHeight)));
    cloned.style.width = `${Math.ceil(exportWidth)}px`;
    cloned.style.height = `${Math.ceil(exportHeight)}px`;
    cloned.style.background = 'none';

    // Remove pan/zoom transform — viewBox handles framing now
    g.removeAttribute('transform');

    // Replace foreignObject elements with native SVG <text> to avoid
    // "tainted canvas" SecurityError (browsers taint canvas when drawing
    // SVG that contains foreignObject/HTML content)
    const foreignObjects = cloned.querySelectorAll('foreignObject');
    foreignObjects.forEach((fo) => {
      const parent = fo.parentElement;
      if (!parent) return;

      const foX = parseFloat(fo.getAttribute('x') || '0');
      const foY = parseFloat(fo.getAttribute('y') || '0');
      const foW = parseFloat(fo.getAttribute('width') || '0');
      const foH = parseFloat(fo.getAttribute('height') || '0');

      // Extract style info from the inner div
      const div = fo.querySelector('div');
      if (!div) { parent.removeChild(fo); return; }

      const style = div.style;
      const text = div.textContent || '';
      const fontSize = parseFloat(style.fontSize) || 14;
      const fontFamily = style.fontFamily || 'system-ui, sans-serif';
      const fontWeight = style.fontWeight || '400';
      const color = style.color || '#333';
      const textAlign = style.textAlign || 'center';

      // Create SVG text element
      const svgText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      svgText.setAttribute('font-size', String(fontSize));
      svgText.setAttribute('font-family', fontFamily);
      svgText.setAttribute('font-weight', fontWeight);
      svgText.setAttribute('fill', color);

      // Vertical centering handled per-line below
      svgText.setAttribute('dominant-baseline', 'central');

      if (textAlign === 'center') {
        svgText.setAttribute('text-anchor', 'middle');
        svgText.setAttribute('x', String(foX + foW / 2));
      } else {
        svgText.setAttribute('text-anchor', 'start');
        const padX = parseFloat(style.paddingLeft || style.padding || '7') || 7;
        svgText.setAttribute('x', String(foX + padX));
      }

      // Word-wrap text to fit within the node box
      const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.5;

      // Parse horizontal padding from div style (format: "7px 9px" or "5px 6.5px")
      const paddingStr = style.padding || '0';
      const paddingParts = paddingStr.split(/\s+/).map((p: string) => parseFloat(p) || 0);
      const padH = paddingParts.length >= 2 ? paddingParts[1] : paddingParts[0];
      const availableWidth = foW - padH * 2;

      // Use an offscreen canvas to measure text width
      const measureCanvas = document.createElement('canvas');
      const measureCtx = measureCanvas.getContext('2d');
      if (measureCtx) {
        measureCtx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      }

      // Word-wrap a single line to fit within availableWidth
      function wrapLine(line: string): string[] {
        if (!measureCtx || !line) return [line];
        if (measureCtx.measureText(line).width <= availableWidth) return [line];

        const words = line.split(' ');
        const wrapped: string[] = [];
        let current = '';

        for (const word of words) {
          const test = current ? `${current} ${word}` : word;
          if (measureCtx.measureText(test).width <= availableWidth) {
            current = test;
          } else {
            if (current) wrapped.push(current);
            current = word; // start new line (even if single word exceeds width)
          }
        }
        if (current) wrapped.push(current);
        return wrapped.length > 0 ? wrapped : [line];
      }

      // Split by explicit newlines first, then word-wrap each line
      const rawLines = text.split('\n');
      const wrappedLines: string[] = [];
      for (const rawLine of rawLines) {
        wrappedLines.push(...wrapLine(rawLine));
      }

      const textX = svgText.getAttribute('x') || '0';
      if (wrappedLines.length === 1) {
        svgText.setAttribute('y', String(foY + foH / 2));
        svgText.textContent = wrappedLines[0];
      } else {
        const totalTextHeight = wrappedLines.length * lineHeight;
        const startY = foY + (foH - totalTextHeight) / 2 + lineHeight / 2;
        wrappedLines.forEach((line, i) => {
          const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
          tspan.setAttribute('x', textX);
          tspan.setAttribute('y', String(startY + i * lineHeight));
          tspan.textContent = line;
          svgText.appendChild(tspan);
        });
      }

      parent.replaceChild(svgText, fo);
    });

    // For opaque PNG: insert a background rect as the first child
    if (!transparent) {
      const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bgRect.setAttribute('x', String(bbox.x - padding));
      bgRect.setAttribute('y', String(bbox.y - padding));
      bgRect.setAttribute('width', String(exportWidth));
      bgRect.setAttribute('height', String(exportHeight));
      bgRect.setAttribute('fill', theme.canvasBg);
      cloned.insertBefore(bgRect, cloned.firstChild);
    }

    // Serialize to string
    const serializer = new XMLSerializer();
    let svgString = serializer.serializeToString(cloned);

    // Ensure SVG namespace is present
    if (!svgString.includes('xmlns=')) {
      svgString = svgString.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    // Create image from SVG
    const img = new Image();
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const blobUrl = URL.createObjectURL(svgBlob);

    img.onload = () => {
      // 2x scale for retina quality
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(exportWidth) * scale;
      canvas.height = Math.ceil(exportHeight) * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // For opaque mode, fill background on canvas too (as fallback)
      if (!transparent) {
        ctx.fillStyle = theme.canvasBg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, Math.ceil(exportWidth), Math.ceil(exportHeight));

      // Trigger download
      canvas.toBlob((blob) => {
        if (!blob) return;
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        const suffix = transparent ? '-transparent' : '';
        a.download = `${state.mindmapName || 'mindmap'}${suffix}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(downloadUrl);
        URL.revokeObjectURL(blobUrl);
      }, 'image/png');

      setIsOpen(false);
    };

    img.onerror = () => {
      console.error('Failed to render SVG to image');
      URL.revokeObjectURL(blobUrl);
      setIsOpen(false);
    };

    img.src = blobUrl;
  }

  return (
    <div
      data-export-button
      style={{
        position: 'fixed',
        top: 16,
        right: 140,
        zIndex: 100,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Trigger button — same style as TemplatePicker */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 14px',
          background: theme.overlayBg,
          border: theme.overlayBorder,
          borderRadius: 8,
          cursor: 'pointer',
          fontSize: 13,
          color: theme.textPrimary,
          boxShadow: theme.overlayShadow,
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      >
        {/* Download icon */}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 2v8M8 10l-3-3M8 10l3-3" stroke={theme.textSecondary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M3 13h10" stroke={theme.textSecondary} strokeWidth="1.2" strokeLinecap="round"/>
        </svg>
        Export
        <svg
          width="10"
          height="6"
          viewBox="0 0 10 6"
          fill="none"
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        >
          <path d="M1 1L5 5L9 1" stroke={theme.textSecondary} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div style={{
          position: 'absolute',
          top: '100%',
          right: 0,
          marginTop: 6,
          background: theme.isDark ? 'rgba(42, 42, 62, 0.98)' : 'rgba(255, 255, 255, 0.96)',
          border: theme.overlayBorder,
          borderRadius: 10,
          boxShadow: theme.isDark ? '0 4px 16px rgba(0, 0, 0, 0.3)' : '0 4px 16px rgba(0, 0, 0, 0.12)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          overflow: 'hidden',
          minWidth: 160,
        }}>
          <button
            onClick={handleExportJSON}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '10px 14px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              color: theme.textPrimary,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = theme.overlayHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            JSON (.json)
          </button>
          <div style={{ height: 1, background: theme.overlayBorder, margin: '2px 0' }} />
          <button
            onClick={() => handleExportPNG(false)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '10px 14px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              color: theme.textPrimary,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = theme.overlayHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            PNG (.png)
          </button>
          <button
            onClick={() => handleExportPNG(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '10px 14px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              fontSize: 13,
              color: theme.textPrimary,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = theme.overlayHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            PNG Transparent (.png)
          </button>
        </div>
      )}
    </div>
  );
}
