declare module "pdf-parse/lib/pdf-parse.js" {
  type PdfParseResult = {
    text: string;
    numpages: number;
    numrender: number;
    info?: Record<string, unknown>;
    metadata?: unknown;
    version?: string;
  };
  function PdfParse(
    buffer: Buffer,
    options?: Record<string, unknown>,
  ): Promise<PdfParseResult>;
  export default PdfParse;
}
