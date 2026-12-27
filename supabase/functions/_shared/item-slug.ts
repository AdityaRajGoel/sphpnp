/** Letters that do not split into a plain letter and an accent. */
const PLAIN: Record<string, string> = { ø: "o", æ: "ae", ß: "ss", ı: "i", ł: "l", đ: "d" };

/** An instrument's name in its address: "S&P 500" is sp-500, "Hermès" is hermes, "L'Oréal" is loreal. */
export function itemSlug(name: string): string {
  return name
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[øæßıłđ]/g, (c) => PLAIN[c])
    .replace(/[&'’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
