import { useState, useEffect, useRef, useCallback } from 'react';
import { useMindmap } from '../store/MindmapContext';
import { useTheme } from '../store/ThemeContext';

// ── Markdown Renderer ────────────────────────────────────

function renderMarkdown(text: string): string {
  if (!text) return '';

  // 1. Escape HTML entities FIRST (XSS prevention)
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  // 2. Code blocks (``` ```) — extract and protect content
  const codeBlocks: string[] = [];
  html = html.replace(/```([\s\S]*?)```/g, (_match, code: string) => {
    const index = codeBlocks.length;
    codeBlocks.push(code.replace(/^\n/, '').replace(/\n$/, ''));
    return `%%CODEBLOCK_${index}%%`;
  });

  // 3. Inline code (` `)
  const inlineCodes: string[] = [];
  html = html.replace(/`([^`]+)`/g, (_match, code: string) => {
    const index = inlineCodes.length;
    inlineCodes.push(code);
    return `%%INLINECODE_${index}%%`;
  });

  // Split into lines for block-level processing
  const lines = html.split('\n');
  const output: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Check for code block placeholder
    const codeBlockMatch = line.match(/^%%CODEBLOCK_(\d+)%%$/);
    if (codeBlockMatch) {
      const idx = parseInt(codeBlockMatch[1]);
      output.push(`<pre><code>${codeBlocks[idx]}</code></pre>`);
      i++;
      continue;
    }

    // Headings
    const h3Match = line.match(/^### (.+)$/);
    if (h3Match) {
      output.push(`<h3>${applyInline(h3Match[1], inlineCodes)}</h3>`);
      i++;
      continue;
    }
    const h2Match = line.match(/^## (.+)$/);
    if (h2Match) {
      output.push(`<h2>${applyInline(h2Match[1], inlineCodes)}</h2>`);
      i++;
      continue;
    }
    const h1Match = line.match(/^# (.+)$/);
    if (h1Match) {
      output.push(`<h1>${applyInline(h1Match[1], inlineCodes)}</h1>`);
      i++;
      continue;
    }

    // Unordered list
    if (line.match(/^- .+$/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^- (.+)$/)) {
        const m = lines[i].match(/^- (.+)$/);
        if (m) items.push(`<li>${applyInline(m[1], inlineCodes)}</li>`);
        i++;
      }
      output.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (line.match(/^\d+\. .+$/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^\d+\. (.+)$/)) {
        const m = lines[i].match(/^\d+\. (.+)$/);
        if (m) items.push(`<li>${applyInline(m[1], inlineCodes)}</li>`);
        i++;
      }
      output.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Empty line = paragraph break
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Regular paragraph — collect consecutive non-empty, non-special lines
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].match(/^#{1,3} /) &&
      !lines[i].match(/^- /) &&
      !lines[i].match(/^\d+\. /) &&
      !lines[i].match(/^%%CODEBLOCK_\d+%%$/)
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      output.push(`<p>${applyInline(paraLines.join('<br/>'), inlineCodes)}</p>`);
    }
  }

  return output.join('');
}

function applyInline(text: string, inlineCodes: string[]): string {
  let result = text;

  // Bold (**text**)
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  // Italic (*text*) — but not inside bold
  result = result.replace(/(?<!\*)\*([^*]+?)\*(?!\*)/g, '<em>$1</em>');

  // Links [text](url)
  result = result.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener">$1</a>',
  );

  // Restore inline code placeholders
  result = result.replace(/%%INLINECODE_(\d+)%%/g, (_match, idx: string) => {
    return `<code>${inlineCodes[parseInt(idx)]}</code>`;
  });

  return result;
}

// ── NotesPanel Component ─────────────────────────────────

interface NotesPanelProps {
  nodeId: string | null;
  onClose: () => void;
}

export function NotesPanel({ nodeId, onClose }: NotesPanelProps) {
  const { state, dispatch } = useMindmap();
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [localNotes, setLocalNotes] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const node = nodeId ? state.nodes[nodeId] : null;

  // Sync local notes when node changes
  useEffect(() => {
    if (node) {
      setLocalNotes(node.notes || '');
      setActiveTab('write');
    }
  }, [nodeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus textarea when panel opens or tab switches to write
  useEffect(() => {
    if (nodeId && activeTab === 'write' && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [nodeId, activeTab]);

  // Escape to close
  useEffect(() => {
    if (!nodeId) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [nodeId, onClose]);

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleNotesChange = useCallback(
    (value: string) => {
      setLocalNotes(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        if (nodeId) {
          dispatch({ type: 'UPDATE_NOTES', nodeId, notes: value });
        }
      }, 300);
    },
    [nodeId, dispatch],
  );

  // Truncate node text for header
  const headerText = node
    ? node.text.length > 40
      ? node.text.slice(0, 40) + '...'
      : node.text
    : '';

  const isOpen = nodeId !== null;

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: theme.backdropColor,
            zIndex: 199,
          }}
        />
      )}

      {/* Panel */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 320,
          zIndex: 200,
          transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.2s ease',
          background: theme.sidebarBg,
          borderLeft: `1px solid ${theme.sidebarBorder}`,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px',
            borderBottom: `1px solid ${theme.sidebarBorder}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: theme.textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: 2,
              }}
            >
              Notes
            </div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: theme.textPrimary,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {headerText}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: 18,
              color: theme.textSecondary,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme.overlayHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            borderBottom: `1px solid ${theme.sidebarBorder}`,
          }}
        >
          {(['write', 'preview'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1,
                padding: '10px 0',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: activeTab === tab ? 600 : 400,
                color: activeTab === tab ? theme.textPrimary : theme.textSecondary,
                borderBottom: activeTab === tab
                  ? '2px solid #4A90D9'
                  : '2px solid transparent',
                fontFamily: 'inherit',
                transition: 'color 0.15s, border-color 0.15s',
              }}
              onMouseEnter={(e) => {
                if (activeTab !== tab) {
                  e.currentTarget.style.color = theme.textPrimary;
                }
              }}
              onMouseLeave={(e) => {
                if (activeTab !== tab) {
                  e.currentTarget.style.color = theme.textSecondary;
                }
              }}
            >
              {tab === 'write' ? 'Write' : 'Preview'}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {activeTab === 'write' ? (
            <textarea
              ref={textareaRef}
              value={localNotes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Add notes for this node... (supports markdown)"
              style={{
                width: '100%',
                height: '100%',
                padding: '12px 16px',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontSize: 13,
                lineHeight: 1.6,
                fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
                background: 'transparent',
                color: theme.textPrimary,
                boxSizing: 'border-box',
              }}
              onKeyDown={(e) => {
                // Prevent Escape from bubbling to other handlers
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onClose();
                }
              }}
            />
          ) : (
            <div
              className="notes-preview"
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(localNotes),
              }}
              style={{
                padding: '12px 16px',
                fontSize: 13,
                lineHeight: 1.6,
                color: theme.textPrimary,
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
              }}
            />
          )}
        </div>

        {/* Preview styles */}
        <style>{`
          .notes-preview h1 {
            font-size: 20px;
            font-weight: 700;
            margin: 0 0 8px 0;
            padding-bottom: 4px;
            border-bottom: 1px solid ${theme.sidebarBorder};
          }
          .notes-preview h2 {
            font-size: 16px;
            font-weight: 600;
            margin: 16px 0 6px 0;
          }
          .notes-preview h3 {
            font-size: 14px;
            font-weight: 600;
            margin: 12px 0 4px 0;
          }
          .notes-preview p {
            margin: 0 0 8px 0;
          }
          .notes-preview ul, .notes-preview ol {
            margin: 0 0 8px 0;
            padding-left: 20px;
          }
          .notes-preview li {
            margin: 2px 0;
          }
          .notes-preview code {
            font-family: ui-monospace, "SF Mono", Menlo, monospace;
            font-size: 12px;
            background: ${theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'};
            padding: 2px 5px;
            border-radius: 3px;
          }
          .notes-preview pre {
            margin: 0 0 8px 0;
            padding: 10px 12px;
            background: ${theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'};
            border-radius: 6px;
            overflow-x: auto;
          }
          .notes-preview pre code {
            background: none;
            padding: 0;
            font-size: 12px;
          }
          .notes-preview a {
            color: #4A90D9;
            text-decoration: none;
          }
          .notes-preview a:hover {
            text-decoration: underline;
          }
          .notes-preview strong {
            font-weight: 600;
          }
        `}</style>
      </div>
    </>
  );
}
