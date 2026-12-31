// The installed PDFKit and bidi-js interfaces used by the statement renderer.
declare module "bidi-js" {
  interface Embedding {
    levels: Uint8Array;
    paragraphs: { start: number; end: number; level: number }[];
  }
  function bidiFactory(): {
    getEmbeddingLevels(text: string, direction?: "ltr" | "rtl"): Embedding;
    getMirroredCharactersMap(text: string, levels: Uint8Array, start?: number, end?: number): Map<number, string>;
  };
  export = bidiFactory;
}

declare module "pdfkit" {
  import { Readable } from "node:stream";

  interface PageOptions {
    size?: string;
    margin?: number;
  }

  class PDFDocument extends Readable {
    constructor(options?: PageOptions & {
      bufferPages?: boolean;
      info?: { Title?: string; Author?: string; CreationDate?: Date };
    });
    page: { width: number; height: number };
    addPage(options?: PageOptions): this;
    end(): void;
    registerFont(name: string, path: string): this;
    font(name: string): this;
    fontSize(size: number): this;
    fillColor(color: string): this;
    image(path: string, x: number, y: number, options: { width: number; height: number }): this;
    text(text: string, x: number, y: number, options: { baseline: string; lineBreak: boolean }): this;
    widthOfString(text: string): number;
  }
  export = PDFDocument;
}
