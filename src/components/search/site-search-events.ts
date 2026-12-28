/** The search box lives in one place (SiteSearch); anything else opens it with this event. */
export const SITE_SEARCH_EVENT = "sphpnp:open-search";
export const openSiteSearch = () => window.dispatchEvent(new Event(SITE_SEARCH_EVENT));
