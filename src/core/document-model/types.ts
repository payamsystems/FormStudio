export type TextDirection = "ltr" | "rtl" | "auto";
export type LayoutMode = "flow" | "positioned";
export type PageUnit = "mm" | "pt" | "in";

export interface Position {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextRun {
  text: string;
  language: string;
  direction: TextDirection;
  emphasis?: Array<"bold" | "italic" | "underline" | "strike">;
  styleRef?: string;
}

export interface ParagraphBlock {
  id: string;
  type: "paragraph";
  runs: TextRun[];
  alignment?: "start" | "center" | "end" | "justify";
  keepTogether?: boolean;
  keepWithNext?: boolean;
  breakBefore?: boolean;
  position?: Position;
}

export interface TableColumn {
  id: string;
  header: TextRun[];
  width?: number;
  alignment?: "start" | "center" | "end";
}

export interface TableCell {
  id: string;
  runs: TextRun[];
  alignment?: "start" | "center" | "end";
  colSpan?: number;
  rowSpan?: number;
}

export interface TableRow {
  id: string;
  cells: TableCell[];
}

export interface TableBlock {
  id: string;
  type: "table";
  columns: TableColumn[];
  rows: TableRow[];
  repeatHeader?: boolean;
  position?: Position;
}

export interface ImageBlock {
  id: string;
  type: "image";
  assetId: string;
  alt: string;
  fit?: "contain" | "cover" | "fill";
  position?: Position;
}

export interface ShapeBlock {
  id: string;
  type: "shape";
  shape: "rectangle" | "ellipse" | "line";
  styleRef?: string;
  position?: Position;
}

export interface PageBreakBlock {
  id: string;
  type: "pageBreak";
  position?: Position;
}

export type DocumentBlock =
  | ParagraphBlock
  | TableBlock
  | ImageBlock
  | ShapeBlock
  | PageBreakBlock;

export interface PageSpec {
  size: "A4" | "Letter" | "Legal" | "custom";
  orientation: "portrait" | "landscape";
  unit: PageUnit;
  width?: number;
  height?: number;
  margins: { top: number; right: number; bottom: number; left: number };
}

export interface DocumentAsset {
  id: string;
  mediaType: string;
  path: string;
  sha256: string;
  alt?: string;
}

export interface DocumentModel {
  schemaVersion: "0.1.0";
  id: string;
  locale: string;
  direction: TextDirection;
  layoutMode: LayoutMode;
  metadata?: { title?: string; description?: string };
  page: PageSpec;
  blocks: DocumentBlock[];
  assets?: DocumentAsset[];
}
