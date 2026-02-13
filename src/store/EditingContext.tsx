import { createContext, useContext, useState, type ReactNode } from 'react';

interface EditingContextValue {
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  editingNodeId: string | null;
  setEditingNodeId: (id: string | null) => void;
}

const EditingContext = createContext<EditingContextValue | null>(null);

export function EditingProvider({ children }: { children: ReactNode }) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);

  return (
    <EditingContext.Provider
      value={{ selectedNodeId, setSelectedNodeId, editingNodeId, setEditingNodeId }}
    >
      {children}
    </EditingContext.Provider>
  );
}

export function useEditing(): EditingContextValue {
  const ctx = useContext(EditingContext);
  if (!ctx) {
    throw new Error('useEditing must be used within an EditingProvider');
  }
  return ctx;
}
