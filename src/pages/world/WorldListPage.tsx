import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import LinkTabs from "@/components/world/LinkTabs";
import StocksTable, { ListNotice } from "@/components/world/StocksTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { shortDate } from "@/lib/market-data";
import { WORLD_HREF } from "@/lib/market-pages";
import { LISTS, listHref, listOf, listStocks } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const SHOWN = 100;

/** /global-markets/lists/:list - the hundred companies at one end of a figure, with the rule in full. */
export default function WorldListPage() {
  const list = listOf(useParams().list);
  const found = useQuery({ queryKey: ["world-named-list", list?.slug], queryFn: () => listStocks({ ...list!.query, count: SHOWN }), enabled: !!list, staleTime: 60 * 60_000 });
  if (!list) return <NotFound />;
  const rows = found.data?.rows;
  const latest = rows?.map((r) => r.as_of).sort().at(-1);
  const leaders = rows?.slice(0, 3).map((r) => r.name).join(", ");
  return (
    <WorldPage
      title={list.title}
      seoTitle={list.title}
      description={`${list.title}: ${leaders ? `${leaders} and more, ` : ""}with prices in rupees, one-year change and P/E. Updated three times a day.`}
      lead={list.rule}
      crumb={list.label}
      state={stateOf(found)}
      updatedAt={latest}
      stats={latest && <HeaderStat label="Prices to" value={shortDate(latest)} />}
    >
      <LinkTabs label="Lists" tabs={LISTS.map((l) => ({ key: l.slug, label: l.label, to: listHref(l.slug), current: l.slug === list.slug }))} />
      <div className="mt-6">
        <ListNotice query={{ isLoading: found.isLoading, data: rows }} rows={20} empty="Nothing fits this rule at the moment." />
        {rows && rows.length > 0 && <StocksTable caption={list.title} rows={rows} columns={list.columns} withMarket numberedFrom={1} />}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        A list by one figure, not a recommendation. To combine figures, use the <Link to={`${WORLD_HREF}/screener`} className="underline underline-offset-4 hover:text-secondary">global screener</Link>. Indian companies are on the <Link to="/screener" className="underline underline-offset-4 hover:text-secondary">Indian screener</Link>.
      </p>
    </WorldPage>
  );
}
