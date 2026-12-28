/** Letters, digits and what company names use; everything PostgREST gives a meaning to is dropped. */
export const cleanTerm = (text: string): string => text.replace(/[^\p{L}\p{N}&\- ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
