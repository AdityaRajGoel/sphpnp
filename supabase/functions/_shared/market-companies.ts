/**
 * The companies on each country page of /global-markets, with the line of
 * business that groups them and picks their peers. A selection of large listed
 * companies, not a ranking. Names are the ones readers search for.
 *
 * A symbol Yahoo stops answering drops out of the tables and loses its page at
 * the next build; nothing else depends on this list being complete.
 */
export const SECTORS = [
  "Software", "Chips", "Electronics", "Internet and media", "Telecom", "Banks", "Insurance", "Financial services",
  "Health care", "Cars", "Consumer goods", "Luxury and apparel", "Retail", "Travel and leisure", "Energy", "Utilities",
  "Mining and metals", "Chemicals and materials", "Industrial goods", "Aerospace and defence", "Transport", "Property and construction",
] as const;
export type Sector = (typeof SECTORS)[number];
export type Company = [symbol: string, name: string, sector: Sector];

export const COMPANIES: Record<string, Company[]> = {
  us: [
    ["AAPL", "Apple", "Electronics"], ["MSFT", "Microsoft", "Software"], ["NVDA", "NVIDIA", "Chips"], ["GOOGL", "Alphabet (Google)", "Internet and media"],
    ["AMZN", "Amazon", "Retail"], ["META", "Meta Platforms", "Internet and media"], ["AVGO", "Broadcom", "Chips"], ["TSLA", "Tesla", "Cars"],
    ["BRK-B", "Berkshire Hathaway", "Financial services"], ["JPM", "JPMorgan Chase", "Banks"], ["LLY", "Eli Lilly", "Health care"], ["WMT", "Walmart", "Retail"],
    ["V", "Visa", "Financial services"], ["MA", "Mastercard", "Financial services"], ["ORCL", "Oracle", "Software"], ["XOM", "ExxonMobil", "Energy"],
    ["COST", "Costco", "Retail"], ["HD", "Home Depot", "Retail"], ["PG", "Procter & Gamble", "Consumer goods"], ["JNJ", "Johnson & Johnson", "Health care"],
    ["UNH", "UnitedHealth", "Health care"], ["NFLX", "Netflix", "Internet and media"], ["BAC", "Bank of America", "Banks"], ["KO", "Coca-Cola", "Consumer goods"],
    ["PEP", "PepsiCo", "Consumer goods"], ["ABBV", "AbbVie", "Health care"], ["MRK", "Merck & Co", "Health care"], ["PFE", "Pfizer", "Health care"],
    ["CRM", "Salesforce", "Software"], ["ADBE", "Adobe", "Software"], ["PLTR", "Palantir", "Software"], ["AMD", "AMD", "Chips"],
    ["INTC", "Intel", "Chips"], ["QCOM", "Qualcomm", "Chips"], ["MU", "Micron", "Chips"], ["TXN", "Texas Instruments", "Chips"],
    ["CSCO", "Cisco", "Electronics"], ["IBM", "IBM", "Software"], ["GS", "Goldman Sachs", "Banks"], ["MCD", "McDonald's", "Travel and leisure"],
    ["NKE", "Nike", "Luxury and apparel"], ["DIS", "Walt Disney", "Internet and media"], ["UBER", "Uber", "Transport"], ["GE", "GE Aerospace", "Aerospace and defence"],
    ["BA", "Boeing", "Aerospace and defence"], ["CAT", "Caterpillar", "Industrial goods"],
  ],
  uk: [
    ["AZN.L", "AstraZeneca", "Health care"], ["HSBA.L", "HSBC", "Banks"], ["SHEL.L", "Shell", "Energy"], ["ULVR.L", "Unilever", "Consumer goods"],
    ["RIO.L", "Rio Tinto", "Mining and metals"], ["RR.L", "Rolls-Royce", "Aerospace and defence"], ["BP.L", "BP", "Energy"], ["GSK.L", "GSK", "Health care"],
    ["REL.L", "RELX", "Internet and media"], ["BARC.L", "Barclays", "Banks"], ["LLOY.L", "Lloyds Banking Group", "Banks"], ["NWG.L", "NatWest", "Banks"],
    ["STAN.L", "Standard Chartered", "Banks"], ["BATS.L", "British American Tobacco", "Consumer goods"], ["DGE.L", "Diageo", "Consumer goods"], ["NG.L", "National Grid", "Utilities"],
    ["BA.L", "BAE Systems", "Aerospace and defence"], ["LSEG.L", "London Stock Exchange Group", "Financial services"], ["TSCO.L", "Tesco", "Retail"], ["VOD.L", "Vodafone", "Telecom"],
    ["GLEN.L", "Glencore", "Mining and metals"], ["PRU.L", "Prudential", "Insurance"],
  ],
  uae: [["EMIRATESNBD.AE", "Emirates NBD", "Banks"], ["EMAAR.AE", "Emaar Properties", "Property and construction"], ["DEWA.AE", "DEWA", "Utilities"], ["DIB.AE", "Dubai Islamic Bank", "Banks"]],
  "saudi-arabia": [
    ["2222.SR", "Saudi Aramco", "Energy"], ["1120.SR", "Al Rajhi Bank", "Banks"], ["1180.SR", "Saudi National Bank", "Banks"], ["7010.SR", "stc (Saudi Telecom)", "Telecom"],
    ["2010.SR", "SABIC", "Chemicals and materials"], ["1211.SR", "Ma'aden", "Mining and metals"], ["2082.SR", "ACWA Power", "Utilities"],
    ["1150.SR", "Alinma Bank", "Banks"], ["2280.SR", "Almarai", "Consumer goods"], ["4013.SR", "Dr Sulaiman Al Habib", "Health care"],
  ],
  singapore: [
    ["D05.SI", "DBS", "Banks"], ["O39.SI", "OCBC Bank", "Banks"], ["U11.SI", "UOB", "Banks"], ["Z74.SI", "Singtel", "Telecom"], ["S68.SI", "Singapore Exchange", "Financial services"],
    ["C6L.SI", "Singapore Airlines", "Travel and leisure"], ["BN4.SI", "Keppel", "Industrial goods"], ["F34.SI", "Wilmar International", "Consumer goods"],
    ["S63.SI", "ST Engineering", "Aerospace and defence"], ["C38U.SI", "CapitaLand Integrated Commercial Trust", "Property and construction"],
  ],
  japan: [
    ["7203.T", "Toyota Motor", "Cars"], ["8306.T", "Mitsubishi UFJ Financial", "Banks"], ["6758.T", "Sony Group", "Electronics"], ["9984.T", "SoftBank Group", "Financial services"],
    ["9983.T", "Fast Retailing (Uniqlo)", "Luxury and apparel"], ["8035.T", "Tokyo Electron", "Chips"], ["6861.T", "Keyence", "Industrial goods"], ["7974.T", "Nintendo", "Internet and media"],
    ["6501.T", "Hitachi", "Industrial goods"], ["8316.T", "Sumitomo Mitsui Financial", "Banks"], ["7267.T", "Honda", "Cars"], ["4063.T", "Shin-Etsu Chemical", "Chemicals and materials"],
    ["9432.T", "NTT", "Telecom"], ["9433.T", "KDDI", "Telecom"], ["8058.T", "Mitsubishi Corporation", "Industrial goods"], ["8001.T", "Itochu", "Industrial goods"],
    ["7011.T", "Mitsubishi Heavy Industries", "Aerospace and defence"], ["4502.T", "Takeda", "Health care"], ["6098.T", "Recruit", "Internet and media"], ["8766.T", "Tokio Marine", "Insurance"],
    ["6857.T", "Advantest", "Chips"], ["7751.T", "Canon", "Electronics"],
  ],
  "hong-kong": [
    ["0700.HK", "Tencent", "Internet and media"], ["9988.HK", "Alibaba", "Retail"], ["0939.HK", "China Construction Bank", "Banks"], ["0005.HK", "HSBC (Hong Kong)", "Banks"],
    ["1299.HK", "AIA", "Insurance"], ["1810.HK", "Xiaomi", "Electronics"], ["3690.HK", "Meituan", "Internet and media"], ["0388.HK", "HKEX", "Financial services"],
    ["9618.HK", "JD.com", "Retail"], ["9999.HK", "NetEase", "Internet and media"], ["9888.HK", "Baidu", "Internet and media"], ["0883.HK", "CNOOC", "Energy"],
    ["0941.HK", "China Mobile", "Telecom"], ["2318.HK", "Ping An Insurance", "Insurance"], ["0016.HK", "Sun Hung Kai Properties", "Property and construction"], ["1024.HK", "Kuaishou", "Internet and media"],
  ],
  china: [
    ["600519.SS", "Kweichow Moutai", "Consumer goods"], ["601398.SS", "ICBC", "Banks"], ["601288.SS", "Agricultural Bank of China", "Banks"], ["601857.SS", "PetroChina", "Energy"],
    ["300750.SZ", "CATL", "Electronics"], ["002594.SZ", "BYD", "Cars"], ["600036.SS", "China Merchants Bank", "Banks"], ["601988.SS", "Bank of China", "Banks"],
    ["000858.SZ", "Wuliangye", "Consumer goods"], ["600900.SS", "China Yangtze Power", "Utilities"], ["601088.SS", "China Shenhua Energy", "Energy"], ["000333.SZ", "Midea", "Electronics"],
    ["600030.SS", "CITIC Securities", "Financial services"], ["688981.SS", "SMIC", "Chips"], ["600276.SS", "Hengrui Pharma", "Health care"],
  ],
  "south-korea": [
    ["005930.KS", "Samsung Electronics", "Electronics"], ["000660.KS", "SK hynix", "Chips"], ["373220.KS", "LG Energy Solution", "Electronics"], ["207940.KS", "Samsung Biologics", "Health care"],
    ["005380.KS", "Hyundai Motor", "Cars"], ["035420.KS", "NAVER", "Internet and media"], ["000270.KS", "Kia", "Cars"], ["068270.KS", "Celltrion", "Health care"],
    ["005490.KS", "POSCO Holdings", "Mining and metals"], ["035720.KS", "Kakao", "Internet and media"], ["105560.KS", "KB Financial", "Banks"], ["055550.KS", "Shinhan Financial", "Banks"],
    ["012450.KS", "Hanwha Aerospace", "Aerospace and defence"],
  ],
  taiwan: [
    ["2330.TW", "TSMC", "Chips"], ["2317.TW", "Hon Hai (Foxconn)", "Electronics"], ["2454.TW", "MediaTek", "Chips"], ["2308.TW", "Delta Electronics", "Electronics"],
    ["2412.TW", "Chunghwa Telecom", "Telecom"], ["2881.TW", "Fubon Financial", "Insurance"], ["2382.TW", "Quanta Computer", "Electronics"], ["3711.TW", "ASE Technology", "Chips"],
    ["2303.TW", "UMC", "Chips"], ["2882.TW", "Cathay Financial", "Insurance"], ["1301.TW", "Formosa Plastics", "Chemicals and materials"], ["2603.TW", "Evergreen Marine", "Transport"],
  ],
  australia: [
    ["CBA.AX", "Commonwealth Bank", "Banks"], ["BHP.AX", "BHP", "Mining and metals"], ["CSL.AX", "CSL", "Health care"], ["NAB.AX", "National Australia Bank", "Banks"],
    ["WBC.AX", "Westpac", "Banks"], ["ANZ.AX", "ANZ", "Banks"], ["MQG.AX", "Macquarie", "Banks"], ["WES.AX", "Wesfarmers", "Retail"],
    ["WOW.AX", "Woolworths Group", "Retail"], ["FMG.AX", "Fortescue", "Mining and metals"], ["TLS.AX", "Telstra", "Telecom"], ["WDS.AX", "Woodside Energy", "Energy"],
    ["TCL.AX", "Transurban", "Transport"], ["GMG.AX", "Goodman Group", "Property and construction"],
  ],
  canada: [
    ["RY.TO", "Royal Bank of Canada", "Banks"], ["TD.TO", "Toronto-Dominion Bank", "Banks"], ["SHOP.TO", "Shopify", "Software"], ["ENB.TO", "Enbridge", "Energy"],
    ["BN.TO", "Brookfield", "Financial services"], ["BMO.TO", "Bank of Montreal", "Banks"], ["CNR.TO", "Canadian National Railway", "Transport"], ["CNQ.TO", "Canadian Natural Resources", "Energy"],
    ["BNS.TO", "Scotiabank", "Banks"], ["CP.TO", "Canadian Pacific Kansas City", "Transport"], ["SU.TO", "Suncor Energy", "Energy"], ["CSU.TO", "Constellation Software", "Software"],
    ["TRI.TO", "Thomson Reuters", "Internet and media"], ["ATD.TO", "Alimentation Couche-Tard", "Retail"], ["MFC.TO", "Manulife", "Insurance"],
  ],
  germany: [
    ["SAP.DE", "SAP", "Software"], ["SIE.DE", "Siemens", "Industrial goods"], ["ALV.DE", "Allianz", "Insurance"], ["DTE.DE", "Deutsche Telekom", "Telecom"],
    ["IFX.DE", "Infineon", "Chips"], ["MBG.DE", "Mercedes-Benz", "Cars"], ["BMW.DE", "BMW", "Cars"], ["BAS.DE", "BASF", "Chemicals and materials"],
    ["MUV2.DE", "Munich Re", "Insurance"], ["VOW3.DE", "Volkswagen", "Cars"], ["ADS.DE", "adidas", "Luxury and apparel"], ["BAYN.DE", "Bayer", "Health care"],
    ["DHL.DE", "DHL Group", "Transport"], ["EOAN.DE", "E.ON", "Utilities"], ["RHM.DE", "Rheinmetall", "Aerospace and defence"], ["ENR.DE", "Siemens Energy", "Industrial goods"],
    ["DBK.DE", "Deutsche Bank", "Banks"], ["MRK.DE", "Merck KGaA", "Health care"],
  ],
  france: [
    ["MC.PA", "LVMH", "Luxury and apparel"], ["OR.PA", "L'Oréal", "Consumer goods"], ["RMS.PA", "Hermès", "Luxury and apparel"], ["TTE.PA", "TotalEnergies", "Energy"],
    ["SAN.PA", "Sanofi", "Health care"], ["AIR.PA", "Airbus", "Aerospace and defence"], ["SU.PA", "Schneider Electric", "Industrial goods"], ["BNP.PA", "BNP Paribas", "Banks"],
    ["CS.PA", "AXA", "Insurance"], ["SAF.PA", "Safran", "Aerospace and defence"], ["AI.PA", "Air Liquide", "Chemicals and materials"], ["EL.PA", "EssilorLuxottica", "Health care"],
    ["DG.PA", "Vinci", "Property and construction"], ["KER.PA", "Kering (Gucci)", "Luxury and apparel"], ["BN.PA", "Danone", "Consumer goods"], ["GLE.PA", "Société Générale", "Banks"],
    ["ORA.PA", "Orange", "Telecom"], ["RNO.PA", "Renault", "Cars"],
  ],
  // The European page repeats companies whose own page is under their country; AB InBev is the exception, as Belgium has none.
  europe: [
    ["ASML.AS", "ASML (Netherlands)", "Chips"], ["SAP.DE", "SAP (Germany)", "Software"], ["MC.PA", "LVMH (France)", "Luxury and apparel"], ["NOVO-B.CO", "Novo Nordisk (Denmark)", "Health care"],
    ["NESN.SW", "Nestlé (Switzerland)", "Consumer goods"], ["NOVN.SW", "Novartis (Switzerland)", "Health care"], ["ITX.MC", "Inditex (Spain)", "Luxury and apparel"], ["ENEL.MI", "Enel (Italy)", "Utilities"],
    ["ABI.BR", "AB InBev (Belgium)", "Consumer goods"],
  ],
  switzerland: [
    ["NESN.SW", "Nestlé", "Consumer goods"], ["NOVN.SW", "Novartis", "Health care"], ["RO.SW", "Roche", "Health care"], ["UBSG.SW", "UBS", "Banks"],
    ["ZURN.SW", "Zurich Insurance", "Insurance"], ["ABBN.SW", "ABB", "Industrial goods"], ["CFR.SW", "Richemont", "Luxury and apparel"], ["LONN.SW", "Lonza", "Health care"],
    ["SIKA.SW", "Sika", "Chemicals and materials"], ["GIVN.SW", "Givaudan", "Chemicals and materials"], ["HOLN.SW", "Holcim", "Property and construction"], ["SREN.SW", "Swiss Re", "Insurance"],
  ],
  italy: [
    ["UCG.MI", "UniCredit", "Banks"], ["ISP.MI", "Intesa Sanpaolo", "Banks"], ["ENEL.MI", "Enel", "Utilities"], ["ENI.MI", "Eni", "Energy"],
    ["RACE.MI", "Ferrari", "Cars"], ["G.MI", "Generali", "Insurance"], ["LDO.MI", "Leonardo", "Aerospace and defence"], ["STLAM.MI", "Stellantis", "Cars"],
    ["TIT.MI", "Telecom Italia", "Telecom"], ["PRY.MI", "Prysmian", "Industrial goods"], ["MONC.MI", "Moncler", "Luxury and apparel"],
  ],
  spain: [
    ["ITX.MC", "Inditex (Zara)", "Luxury and apparel"], ["SAN.MC", "Banco Santander", "Banks"], ["IBE.MC", "Iberdrola", "Utilities"], ["BBVA.MC", "BBVA", "Banks"],
    ["CABK.MC", "CaixaBank", "Banks"], ["FER.MC", "Ferrovial", "Property and construction"], ["AMS.MC", "Amadeus", "Software"], ["TEF.MC", "Telefónica", "Telecom"],
    ["REP.MC", "Repsol", "Energy"], ["AENA.MC", "Aena", "Transport"],
  ],
  netherlands: [
    ["ASML.AS", "ASML", "Chips"], ["INGA.AS", "ING", "Banks"], ["PRX.AS", "Prosus", "Internet and media"], ["ADYEN.AS", "Adyen", "Financial services"],
    ["AD.AS", "Ahold Delhaize", "Retail"], ["HEIA.AS", "Heineken", "Consumer goods"], ["PHIA.AS", "Philips", "Health care"], ["WKL.AS", "Wolters Kluwer", "Internet and media"],
    ["ASM.AS", "ASM International", "Chips"], ["UMG.AS", "Universal Music", "Internet and media"], ["KPN.AS", "KPN", "Telecom"],
  ],
  sweden: [
    ["INVE-B.ST", "Investor AB", "Financial services"], ["ATCO-A.ST", "Atlas Copco", "Industrial goods"], ["VOLV-B.ST", "Volvo", "Industrial goods"], ["ASSA-B.ST", "Assa Abloy", "Industrial goods"],
    ["SAND.ST", "Sandvik", "Industrial goods"], ["SEB-A.ST", "SEB", "Banks"], ["ERIC-B.ST", "Ericsson", "Electronics"], ["HM-B.ST", "H&M", "Luxury and apparel"],
    ["SWED-A.ST", "Swedbank", "Banks"], ["SHB-A.ST", "Handelsbanken", "Banks"], ["TELIA.ST", "Telia", "Telecom"], ["EQT.ST", "EQT", "Financial services"],
  ],
  denmark: [
    ["NOVO-B.CO", "Novo Nordisk", "Health care"], ["DSV.CO", "DSV", "Transport"], ["MAERSK-B.CO", "Maersk", "Transport"], ["DANSKE.CO", "Danske Bank", "Banks"],
    ["VWS.CO", "Vestas", "Industrial goods"], ["CARL-B.CO", "Carlsberg", "Consumer goods"], ["ORSTED.CO", "Ørsted", "Utilities"], ["COLO-B.CO", "Coloplast", "Health care"],
    ["GMAB.CO", "Genmab", "Health care"], ["PNDORA.CO", "Pandora", "Luxury and apparel"],
  ],
  norway: [
    ["EQNR.OL", "Equinor", "Energy"], ["DNB.OL", "DNB Bank", "Banks"], ["NHY.OL", "Norsk Hydro", "Mining and metals"], ["TEL.OL", "Telenor", "Telecom"], ["MOWI.OL", "Mowi", "Consumer goods"],
    ["AKRBP.OL", "Aker BP", "Energy"], ["KOG.OL", "Kongsberg Gruppen", "Aerospace and defence"], ["YAR.OL", "Yara International", "Chemicals and materials"], ["ORK.OL", "Orkla", "Consumer goods"], ["SALM.OL", "SalMar", "Consumer goods"],
  ],
  turkey: [
    ["THYAO.IS", "Turkish Airlines", "Travel and leisure"], ["GARAN.IS", "Garanti BBVA", "Banks"], ["KCHOL.IS", "Koç Holding", "Industrial goods"], ["ASELS.IS", "Aselsan", "Aerospace and defence"],
    ["TUPRS.IS", "Tüpraş", "Energy"], ["AKBNK.IS", "Akbank", "Banks"], ["BIMAS.IS", "BİM", "Retail"], ["EREGL.IS", "Erdemir", "Mining and metals"],
    ["FROTO.IS", "Ford Otosan", "Cars"], ["SISE.IS", "Şişecam", "Chemicals and materials"], ["YKBNK.IS", "Yapı Kredi", "Banks"],
  ],
  brazil: [
    ["PETR4.SA", "Petrobras", "Energy"], ["VALE3.SA", "Vale", "Mining and metals"], ["ITUB4.SA", "Itaú Unibanco", "Banks"], ["BBAS3.SA", "Banco do Brasil", "Banks"],
    ["BBDC4.SA", "Bradesco", "Banks"], ["WEGE3.SA", "WEG", "Industrial goods"], ["ABEV3.SA", "Ambev", "Consumer goods"], ["B3SA3.SA", "B3", "Financial services"],
    ["SUZB3.SA", "Suzano", "Chemicals and materials"], ["RENT3.SA", "Localiza", "Transport"],
  ],
  mexico: [
    ["WALMEX.MX", "Walmart de México", "Retail"], ["AMXB.MX", "América Móvil", "Telecom"], ["GMEXICOB.MX", "Grupo México", "Mining and metals"], ["GFNORTEO.MX", "Banorte", "Banks"],
    ["FEMSAUBD.MX", "FEMSA", "Retail"], ["CEMEXCPO.MX", "Cemex", "Property and construction"], ["AC.MX", "Arca Continental", "Consumer goods"], ["BIMBOA.MX", "Grupo Bimbo", "Consumer goods"], ["GAPB.MX", "Grupo Aeroportuario del Pacífico", "Transport"],
  ],
  indonesia: [
    ["BBCA.JK", "Bank Central Asia", "Banks"], ["BBRI.JK", "Bank Rakyat Indonesia", "Banks"], ["BMRI.JK", "Bank Mandiri", "Banks"], ["TLKM.JK", "Telkom Indonesia", "Telecom"],
    ["ASII.JK", "Astra International", "Cars"], ["BYAN.JK", "Bayan Resources", "Energy"], ["BBNI.JK", "Bank Negara Indonesia", "Banks"], ["ICBP.JK", "Indofood CBP", "Consumer goods"], ["UNVR.JK", "Unilever Indonesia", "Consumer goods"],
  ],
  malaysia: [
    ["1155.KL", "Maybank", "Banks"], ["1295.KL", "Public Bank", "Banks"], ["1023.KL", "CIMB", "Banks"], ["5347.KL", "Tenaga Nasional", "Utilities"],
    ["5819.KL", "Hong Leong Bank", "Banks"], ["5183.KL", "Petronas Chemicals", "Chemicals and materials"], ["8869.KL", "Press Metal", "Mining and metals"], ["6947.KL", "CelcomDigi", "Telecom"], ["3182.KL", "Genting", "Travel and leisure"],
  ],
  thailand: [
    ["DELTA.BK", "Delta Electronics Thailand", "Electronics"], ["PTT.BK", "PTT", "Energy"], ["ADVANC.BK", "Advanced Info Service", "Telecom"], ["AOT.BK", "Airports of Thailand", "Transport"],
    ["SCB.BK", "SCB X", "Banks"], ["CPALL.BK", "CP All", "Retail"], ["KBANK.BK", "Kasikornbank", "Banks"], ["PTTEP.BK", "PTT Exploration and Production", "Energy"], ["BDMS.BK", "Bangkok Dusit Medical Services", "Health care"],
  ],
  "new-zealand": [
    ["FPH.NZ", "Fisher & Paykel Healthcare", "Health care"], ["AIA.NZ", "Auckland Airport", "Transport"], ["MEL.NZ", "Meridian Energy", "Utilities"], ["IFT.NZ", "Infratil", "Financial services"], ["SPK.NZ", "Spark", "Telecom"],
    ["CEN.NZ", "Contact Energy", "Utilities"], ["MFT.NZ", "Mainfreight", "Transport"], ["EBO.NZ", "Ebos", "Health care"],
  ],
  israel: [
    ["TEVA.TA", "Teva Pharmaceutical", "Health care"], ["LUMI.TA", "Bank Leumi", "Banks"], ["POLI.TA", "Bank Hapoalim", "Banks"], ["ESLT.TA", "Elbit Systems", "Aerospace and defence"],
    ["NICE.TA", "NICE", "Software"], ["ICL.TA", "ICL Group", "Chemicals and materials"], ["DSCT.TA", "Israel Discount Bank", "Banks"], ["MZTF.TA", "Mizrahi Tefahot", "Banks"], ["BEZQ.TA", "Bezeq", "Telecom"],
  ],
  "south-africa": [
    ["NPN.JO", "Naspers", "Internet and media"], ["CPI.JO", "Capitec", "Banks"], ["FSR.JO", "FirstRand", "Banks"], ["SBK.JO", "Standard Bank", "Banks"],
    ["AGL.JO", "Anglo American", "Mining and metals"], ["MTN.JO", "MTN", "Telecom"], ["SOL.JO", "Sasol", "Chemicals and materials"], ["GFI.JO", "Gold Fields", "Mining and metals"],
    ["ANG.JO", "AngloGold Ashanti", "Mining and metals"], ["SHP.JO", "Shoprite", "Retail"], ["VOD.JO", "Vodacom", "Telecom"], ["DSY.JO", "Discovery", "Insurance"],
  ],
};
