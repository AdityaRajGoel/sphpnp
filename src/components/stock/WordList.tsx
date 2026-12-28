/** "Chairperson, Executive": each term in its own element, so the Hindi switch can put every one into words. */
export default function WordList({ words }: { words: readonly (string | null | undefined)[] }) {
  const told = words.filter((w): w is string => Boolean(w));
  if (told.length === 0) return <>—</>;
  return <>{told.map((w, i) => <span key={`${w}${i}`}>{i > 0 && ", "}<span>{w}</span></span>)}</>;
}
