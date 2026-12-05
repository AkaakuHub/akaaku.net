import type { PaperLink } from "../paper-links";
import type { BoardNotice } from "../notices";

export interface PrintedPaper {
  bitmap: ImageBitmap;
  links: readonly PaperLink[];
}

export interface PrintRequest {
  id: number;
  notices: readonly BoardNotice[];
  stock: Blob;
  avatar: Blob | null;
  language: Blob | null;
  team: Blob | null;
  textureSize: number;
}

export type PrintResponse =
  | { id: number; ok: true; papers: PrintedPaper[] }
  | { id: number; ok: false; message: string };
