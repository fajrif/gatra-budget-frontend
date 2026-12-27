import { useState, useRef, useEffect, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ICellRendererParams } from 'ag-grid-community';
import { MoreVertical, Pencil, Trash2, Eye } from 'lucide-react';
import { useConfirm } from '@/hooks/useConfirm';

/**
 * Kebab menu rendered inside the cell. The action handlers arrive through
 * `colDef.cellRendererParams` (declared in `src/types/ag-grid.d.ts`), which AG
 * Grid merges directly onto this component's own params rather than closure
 * scope, which is why AG Grid recreates this component per column.
 */
const ActionMenuCellRenderer = <TData extends { id: string }>(
  params: ICellRendererParams<TData>,
) => {
  const { data, onEdit, onDelete, onView, extraActions, canManage, editLabel = 'Ubah' } = params;
  const extra = data && extraActions ? extraActions(data) : [];
  const manageable = !data || !canManage || canManage(data);

  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const confirm = useConfirm();

  useEffect(() => {
    // DOM `MouseEvent`, not React's synthetic `MouseEvent`.
    const handleClickOutside = (event: globalThis.MouseEvent) => {
      const target = event.target as Node | null;
      if (
        menuRef.current &&
        target &&
        !menuRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();

    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPosition({
        top: rect.bottom + 4,
        left: rect.right - 120,
      });
    }

    setIsOpen(!isOpen);
  };

  const handleView = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setIsOpen(false);
    if (onView && data) onView(data);
  };

  // The page that supplies an extra action confirms it when destructive.
  const handleExtra = (e: MouseEvent<HTMLButtonElement>, onClick: (row: TData) => void) => {
    e.stopPropagation();
    setIsOpen(false);
    if (data) onClick(data);
  };

  const handleEdit = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setIsOpen(false);
    if (onEdit && data) onEdit(data);
  };

  const handleDelete = async (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setIsOpen(false);
    if (await confirm({ message: 'Yakin ingin menghapus data ini?' })) {
      if (onDelete && data) onDelete(data);
    }
  };

  return (
    <div className="flex justify-center items-center h-full">
      <button
        ref={buttonRef}
        onClick={handleToggle}
        className="p-1 rounded hover:bg-slate-200 transition-colors"
        type="button"
      >
        <MoreVertical className="w-4 h-4 text-slate-600" />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[9999] bg-white rounded-md shadow-lg border border-slate-200 py-1 min-w-[120px]"
            style={{ top: menuPosition.top, left: menuPosition.left }}
          >
            {extra.map((item) => (
              <button
                key={item.label}
                onClick={(e) => handleExtra(e, item.onClick)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 ${
                  item.danger ? 'text-red-600' : 'text-slate-700'
                }`}
                type="button"
              >
                {item.label}
              </button>
            ))}
            {onView && (
              <button
                onClick={handleView}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                type="button"
              >
                <Eye className="w-4 h-4" />
                Lihat
              </button>
            )}
            {manageable && (
              <>
                <button
                  onClick={handleEdit}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  type="button"
                >
                  <Pencil className="w-4 h-4" />
                  {editLabel}
                </button>
                <button
                  onClick={handleDelete}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  type="button"
                >
                  <Trash2 className="w-4 h-4" />
                  Hapus
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
};

export default ActionMenuCellRenderer;