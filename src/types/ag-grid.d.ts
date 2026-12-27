import 'ag-grid-community';

/**
 * AG Grid's `cellRendererParams` is typed as `any` by default, which means custom
 * callbacks passed through it are completely unchecked. Merging our own keys in
 * gives those callbacks real signatures everywhere they are declared.
 *
 * AG Grid merges `colDef.cellRendererParams` directly onto the params object a
 * cell renderer receives (there is no nested `params.cellRendererParams` at
 * runtime) — these keys must live at the top level of `ICellRendererParams`
 * itself, not nested under a `cellRendererParams` property.
 */
declare module 'ag-grid-community' {
  interface ICellRendererParams<TData = unknown, TValue = unknown, TContext = unknown> {
    /** Row edit handler supplied by the hosting page. */
    onEdit?: (row: TData) => void;
    /** Row delete handler supplied by the hosting page. */
    onDelete?: (row: TData) => void;
    /** Row view handler, where the resource supports a detail view. */
    onView?: (row: TData) => void;
    /** False hides the row's Ubah and Hapus entries (e.g. a record only its maker or an admin may change). */
    canManage?: (row: TData) => boolean;
    /** Label of the edit entry; defaults to "Ubah". */
    editLabel?: string;
    /** Extra entries for the row's action menu, computed from the row (e.g. Kliring states). */
    extraActions?: (row: TData) => GridRowAction<TData>[];
    /** Expand/collapse handler for tree-like rows (`ProjectGroupTreeCellRenderer`). */
    onToggle?: (row: TData) => void;
    /** Tooltip copy for `TooltipCellRenderer`; defaults to the cell value. */
    tooltipText?: string;
    /** Tailwind class fragments for `BadgeCellRenderer`. */
    badgeClasses?: BadgeClassNames;
  }
}

/** One extra entry in the row action menu of `ActionMenuCellRenderer`. */
export interface GridRowAction<TData = unknown> {
  label: string;
  onClick: (row: TData) => void;
  /** Red text, for destructive entries. */
  danger?: boolean;
}

/** Optional Tailwind classes for each part of a `BadgeCellRenderer` pill. */
export interface BadgeClassNames {
  bg?: string;
  text?: string;
  border?: string;
}