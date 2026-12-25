// Headlines that carry someone's call on a share: a price target, a buy, sell or hold
// rating, a list of stocks to buy, a share price prediction, advice to apply for an issue.
//
// The site belongs to a stockbroker's Authorised Person, not a registered research analyst.
// SEBI's Research Analysts Regulations (as amended to 10 Oct 2026) count a buy/sell/hold
// recommendation, a price target and an opinion on a public offer as research services, and
// its circular of 29 Jan 2025 bars a broker's agents from association with anyone giving
// unregistered recommendations. Neither names an automatic list of headlines; a call printed
// on a stock's page still reads as one the site is passing on, so none is shown.
//
// News stays: a stake sold, an order won, a buyback, a sales target, a credit rating.
//
// Pure: no fetch, no Deno APIs.

/** Rating agencies grade a company's debt, not its shares. */
const CREDIT_RATING =
  /\b(?:crisil|icra|care ?edge|care ratings?|india ratings|ind-ra|acuit[eé]|brickwork|infomerics|moody'?s|fitch|s&p global|credit ratings?|debt ratings?|bank (?:loan |facilit\w+ )?ratings?|esg (?:ratings?|scores?)|long[- ]term rating|issuer rating)\b/i;

const CALL = String.raw`(?:accumulate|(?:strong )?buy|(?:strong )?sell|hold|reduce|neutral|overweight|underweight|equal[- ]?weight|outperform\w*|underperform\w*|market perform)`;
const BROKER =
  String.raw`\b(?:analysts?|brokerages?|brokers?|jefferies|nomura|clsa|citi|goldman(?: sachs)?|morgan stanley|macquarie|ubs|jp ?morgan|motilal(?: oswal)?|kotak (?:institutional|securities)|icici securities|hdfc securities|jm financial|emkay|nuvama|axis (?:securities|capital)|antique|elara|prabhudas\w*|marketsmojo|bernstein|hsbc|bofa|sharekhan|nirmal bang|anand rathi|yes securities|centrum|equirus|systematix|choice|religare|geojit|360 one capital|sbi securities|icici direct|axis direct|mofsl)\b`;

const ADVICE: readonly RegExp[] = [
  // Price targets.
  /\b(?:target prices?|price targets?|(?:share|stock) target|stop[- ]?loss|fair value estimate)\b/i,
  /^(?:buy|sell|accumulate|hold|reduce|add)\b.*\btarget\b|\bshare price\b.{0,60}\btargets?\b|\bbrokerages? targets?\b|\btarget levels?\b/i,
  new RegExp(String.raw`${BROKER}.{0,60}\b(?:rais|lift|cut|hik|trim|lower|revis|slash|keep|set)\w*\b.{0,40}\btargets?\b`, "i"),
  /\bfor target\b|\btargets explained\b|\bpicks \d+ stocks\b/i,
  /\b(?:tp|tgt|sl)\s*(?:of|at|to|:|-|–)?\s*(?:rs\.?|₹|inr)?\s?\d/i,
  // An "analyst call" is the company's own results call; a "brokerage call" is a view on the share.
  /\b(?:analysts?|brokerages?|brokers?)['’]? (?:review|ratings?|views?|recommendations?)\b|\b(?:brokerage|broker(?:['’]s)?) calls?\b|\bresearch & ratings\b/i,
  /\bsee[sn]?\b.{0,40}\bupsides?\b|\bupside (?:potential|of)\b|\d+% (?:upside|returns? in\b.{0,20}\bstocks?)\b/i,
  // Ratings on the share.
  new RegExp(String.raw`\brated\b.{0,12}\b${CALL}\b|\b(?:upgrad|downgrad)(?:e|es|ed|ing)\b.{0,45}\b(?:to|from|at) ['"‘“]?${CALL}\b`, "i"),
  new RegExp(String.raw`\b(?:initiat|reiterat|maintain|retain|assign)\w*\b.{0,30}\b(?:coverage|ratings?)\b|\b(?:recommend|reiterat)\w*\b.{0,20}\b(?:buy|sell|hold|subscrib(?:e|ing)|buying|selling)\b`, "i"),
  new RegExp(String.raw`${BROKER}.{0,50}\b(?:initiat|reiterat|maintain|retain|assign|say)\w*\b.{0,12}(?<!to )\b${CALL}\b`, "i"),
  new RegExp(String.raw`\b(?:initiat|keep|retain|maintain|reiterat)\w*\s+(?:an? |its )?['"‘“]?${CALL}['"’”]?\s+(?:on|at|with|for)\b|\b(?:over|under)weight on\b`, "i"),
  new RegExp(String.raw`(?:[:–|]\s*|^['"‘“]|\s['"‘“])${CALL}['"’”]?\s*(?:ratings?|calls?|tag|$|[;:]\s)`, "i"),
  new RegExp(String.raw`(?:^|[.:|]\s*)(?:buy|sell|accumulate) .{2,40}\b(?:futures|cash|shares? at)\b`, "i"),
  /\b(?:buy|sell|hold|accumulate|outperform|overweight|underweight)['"’”]?\s+(?:ratings?|calls?|tag|recommendations?|signals?)\b/i,
  new RegExp(String.raw`${BROKER}.{0,60}\b(?:upgrad\w*|downgrad\w*|(?:up|down)graded?|bullish|bearish|top picks?|recommend\w*|favour\w*)\b|\bis (?:bullish|bearish) on\b`, "i"),
  /\b(?:up|down)graded? by\b/i,
  // Picks and bets. "Picks up a stake" and "picks a vendor" are news.
  new RegExp(String.raw`(?:${BROKER}|\bexperts?\b).{0,40}\b(?:picks?\b(?!\s+(?:up|stake|\d))|bets? on\b)`, "i"),
  /\bpicks?\s*:|\b\d+ (?:\w+ ){0,3}picks\b|\bpreferred\b.{0,20}\b(?:picks|bets)\b|\b(?:picks|bets) for 20\d\d\b|\bnames for its 20\d\d portfolio\b|\b(?:most|least) attractive stocks?\b|बेहतरीन.{0,20}picks/i,
  // Buy or sell, asked or answered.
  /\bshould (?:you|i|investors?|we)\b|\bwhat should (?:investors?|you|shareholders?)\b/i,
  /\b(?:buy|sell|hold|subscribe|apply|avoid|skip|exit|invest),? or (?:not|buy|sell|hold|subscribe|apply|avoid|skip|exit|wait|stay)\b|\bbuy,? (?:or )?sell,? (?:or )?hold\b/i,
  /^(?:buy|sell|hold|accumulate)\b.*(?:\bon dips\b|\bsays\b|;\s*(?:buy|sell|hold)\b)|\bbuy on dips\b|\|\s*(?:buy|sell)\?|\bis a (?:buy|sell)\b|\blong[- ]term buy\b|\bbuy more or\b/i,
  /\b(?:hold|buy|sell|exit) or book\b|\bbook (?:listing gains|profits?)\b.{0,6}\bor\b|\bwhich (?:\w+ )?stocks? (?:is|to|should)\b|\bexperts? answers?\b/i,
  /\b(?:stocks?|shares?|scrips?|picks?|smallcaps?|midcaps?|ipos?) (?:to|for) (?:buy|sell|bet|accumulate|own|consider|bag|invest|trade|short|subscribe)\b|\b(?:stocks?|shares?|trading) (?:ideas?|picks?|recommendations?|tips)\b|\b(?:top|diwali|new year|muhurat|expert|value|smallcap|midcap|large-cap|small-cap)\b.{0,20}\b(?:picks?|bets)\b/i,
  /\b(?:is it (?:a )?(?:good|right) (?:time|stock)|(?:right )?time to (?:buy|sell|exit|book)|good (?:buy|time to buy)|worth (?:buying|investing|subscribing)|buy(?:ing)? (?:opportunity|the dip|on dips)|opportunity to buy|must[- ](?:buy|own|have) stocks?)\b/i,
  /\b(?:trading|intraday|btst|swing|positional|f&o) (?:calls?|tips?|ideas?|picks?|recommendations?)\b/i,
  // Predictions, and verdicts on what a share is worth.
  /\b(?:share|stock)s?(?: price)? (?:prediction|forecast|outlook|projection)s?\b|\bprice predictions?\b|\banalysts?'? (?:predictions?|forecasts?)\b/i,
  /\bmulti-?baggers?\b|\bwealth[- ](?:creat|build)\w+\b.{0,20}\bstocks?\b/i,
  /\b(?:shares?|stocks?|scrip)\b(?! (?:sale|issue|split|swap)).{0,30}\b(?:may|could|can|likely to)\b.{0,12}\b(?:rally|surge|jump|zoom|see higher)\b|\boutlook for the (?:day|week|month)\b/i,
  /\bvaluation shifts? (?:signals?|to)\b|\bprice attractiveness\b|\battractive valuations?\b|\boverpriced\b/i,
  /\b(?:attractively valued|undervalued|overvalued|(?:looks?|appears?) (?:cheap|expensive))\b/i,
  // Chart calls.
  /\bbreakout stocks?\b|\bpoised for (?:a )?breakout\b|\btechnical (?:calls?|picks?|views?|signals?|improvements?|momentum|downturn)\b|\b(?:bullish|bearish) (?:momentum|outlook|signals?|trend|technical\w*)\b|\bkey (?:levels?|supports?|resistance)\b|\bsupports? (?:and|&) resistance\b|\b(?:turns?|confirms?) (?:bullish|bearish)\b|\bstrong on (?:the )?charts\b|\bwhere (?:is|are) the(?:se)? stocks? headed\b|\btech query\b|\bstock (?:radar|of the day)\b/i,
];

/** Whether a headline is somebody's call on a share or an issue, as opposed to news about the company. */
export function isAdviceHeadline(title: string): boolean {
  const text = title.replace(/\s+/g, " ").trim();
  if (CREDIT_RATING.test(text) && !/\b(?:target price|price target|stocks? to buy)\b/i.test(text)) return false;
  return ADVICE.some((pattern) => pattern.test(text));
}
