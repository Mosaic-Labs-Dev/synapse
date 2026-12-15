/** One uploaded file, as text, before we know what kind it is. */
export interface UploadedDocument {
  /** The file name, as the student uploaded it. */
  name: string;
  /** Text of each page, in order. A page with no text (a scan or a diagram) is "". */
  pages: string[];
}
