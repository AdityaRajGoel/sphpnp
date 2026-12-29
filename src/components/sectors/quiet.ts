import { useQuery } from "@tanstack/react-query";

const HOUR = 60 * 60_000;

/** An extra block's data: undefined while it loads. A failed read logs a warning and is null, so the block stays away; the page is unaffected. */
export function useQuietQuery<T>(key: unknown[], load: () => Promise<T>): T | null | undefined {
  const { data } = useQuery({
    queryKey: key,
    staleTime: HOUR,
    queryFn: () => load().catch((e: unknown) => {
      console.warn(`Sector page: ${String(key[0])} could not be loaded`, e);
      return null;
    }),
  });
  return data;
}
