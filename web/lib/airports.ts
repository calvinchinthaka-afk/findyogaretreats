// Airports hosts can find by name, town or code. Anything not listed can still be typed in.
const LIST = `LHR|London Heathrow|United Kingdom
LGW|London Gatwick|United Kingdom
STN|London Stansted|United Kingdom
LTN|London Luton|United Kingdom
LCY|London City|United Kingdom
MAN|Manchester Airport|United Kingdom
BHX|Birmingham Airport|United Kingdom
BRS|Bristol Airport|United Kingdom
EXT|Exeter Airport|United Kingdom
NQY|Newquay Airport|United Kingdom
CWL|Cardiff Airport|United Kingdom
LPL|Liverpool John Lennon Airport|United Kingdom
LBA|Leeds Bradford Airport|United Kingdom
NCL|Newcastle Airport|United Kingdom
EDI|Edinburgh Airport|United Kingdom
GLA|Glasgow Airport|United Kingdom
INV|Inverness Airport|United Kingdom
ABZ|Aberdeen Airport|United Kingdom
BFS|Belfast International|United Kingdom
DUB|Dublin Airport|Ireland
SNN|Shannon Airport|Ireland
ORK|Cork Airport|Ireland
NOC|Ireland West Airport, Knock|Ireland
LIS|Lisbon Airport|Portugal
OPO|Porto Airport|Portugal
FAO|Faro Airport|Portugal
FNC|Madeira Airport, Funchal|Portugal
PDL|Ponta Delgada Airport, Azores|Portugal
MAD|Madrid Barajas|Spain
BCN|Barcelona El Prat|Spain
GRO|Girona Costa Brava|Spain
REU|Reus Airport|Spain
VLC|Valencia Airport|Spain
ALC|Alicante Airport|Spain
RMU|Murcia International|Spain
LEI|Almería Airport|Spain
AGP|Málaga Costa del Sol|Spain
GRX|Granada Jaén Airport|Spain
SVQ|Seville Airport|Spain
XRY|Jerez Airport|Spain
BIO|Bilbao Airport|Spain
SDR|Santander Airport|Spain
OVD|Asturias Airport|Spain
SCQ|Santiago de Compostela|Spain
PMI|Palma de Mallorca|Spain
IBZ|Ibiza Airport|Spain
MAH|Menorca Airport|Spain
TFS|Tenerife South|Spain
TFN|Tenerife North|Spain
LPA|Gran Canaria Airport|Spain
ACE|Lanzarote Airport|Spain
FUE|Fuerteventura Airport|Spain
SPC|La Palma Airport|Spain
CDG|Paris Charles de Gaulle|France
ORY|Paris Orly|France
BVA|Paris Beauvais|France
NCE|Nice Côte d’Azur|France
MRS|Marseille Provence|France
LYS|Lyon Saint-Exupéry|France
TLS|Toulouse Blagnac|France
BOD|Bordeaux Mérignac|France
BIQ|Biarritz Airport|France
MPL|Montpellier Airport|France
PGF|Perpignan Airport|France
CCF|Carcassonne Airport|France
BZR|Béziers Airport|France
FNI|Nîmes Airport|France
EGC|Bergerac Airport|France
LIG|Limoges Airport|France
LRH|La Rochelle Airport|France
NTE|Nantes Atlantique|France
AJA|Ajaccio Airport, Corsica|France
BIA|Bastia Airport, Corsica|France
FSC|Figari Airport, Corsica|France
GVA|Geneva Airport|Switzerland
ZRH|Zurich Airport|Switzerland
BSL|Basel Mulhouse Airport|Switzerland
FCO|Rome Fiumicino|Italy
CIA|Rome Ciampino|Italy
MXP|Milan Malpensa|Italy
LIN|Milan Linate|Italy
BGY|Milan Bergamo|Italy
VCE|Venice Marco Polo|Italy
TSF|Venice Treviso|Italy
VRN|Verona Airport|Italy
BLQ|Bologna Airport|Italy
FLR|Florence Airport|Italy
PSA|Pisa Airport|Italy
PEG|Perugia Airport, Umbria|Italy
AOI|Ancona Airport|Italy
NAP|Naples Airport|Italy
BRI|Bari Airport|Italy
BDS|Brindisi Airport|Italy
SUF|Lamezia Terme Airport|Italy
CTA|Catania Airport, Sicily|Italy
PMO|Palermo Airport, Sicily|Italy
TPS|Trapani Airport, Sicily|Italy
CAG|Cagliari Airport, Sardinia|Italy
OLB|Olbia Airport, Sardinia|Italy
AHO|Alghero Airport, Sardinia|Italy
ATH|Athens International|Greece
SKG|Thessaloniki Airport|Greece
CFU|Corfu Airport|Greece
ZTH|Zakynthos Airport|Greece
EFL|Kefalonia Airport|Greece
PVK|Preveza Airport, Lefkada|Greece
KLX|Kalamata Airport|Greece
HER|Heraklion Airport, Crete|Greece
CHQ|Chania Airport, Crete|Greece
JTR|Santorini Airport|Greece
JMK|Mykonos Airport|Greece
PAS|Paros Airport|Greece
JNX|Naxos Airport|Greece
RHO|Rhodes Airport|Greece
KGS|Kos Airport|Greece
AOK|Karpathos Airport|Greece
SMI|Samos Airport|Greece
MJT|Lesbos Airport, Mytilene|Greece
JSI|Skiathos Airport|Greece
LCA|Larnaca Airport|Cyprus
PFO|Paphos Airport|Cyprus
MLA|Malta International|Malta
IST|Istanbul Airport|Türkiye
SAW|Istanbul Sabiha Gökçen|Türkiye
AYT|Antalya Airport|Türkiye
DLM|Dalaman Airport|Türkiye
BJV|Bodrum Milas Airport|Türkiye
ADB|Izmir Airport|Türkiye
ZAG|Zagreb Airport|Croatia
SPU|Split Airport|Croatia
DBV|Dubrovnik Airport|Croatia
ZAD|Zadar Airport|Croatia
PUY|Pula Airport|Croatia
RJK|Rijeka Airport, Krk|Croatia
LJU|Ljubljana Airport|Slovenia
TIV|Tivat Airport|Montenegro
TGD|Podgorica Airport|Montenegro
TIA|Tirana Airport|Albania
SOF|Sofia Airport|Bulgaria
VAR|Varna Airport|Bulgaria
BOJ|Burgas Airport|Bulgaria
OTP|Bucharest Otopeni|Romania
CLJ|Cluj-Napoca Airport|Romania
BUD|Budapest Airport|Hungary
PRG|Prague Airport|Czechia
VIE|Vienna Airport|Austria
SZG|Salzburg Airport|Austria
INN|Innsbruck Airport|Austria
MUC|Munich Airport|Germany
FRA|Frankfurt Airport|Germany
BER|Berlin Brandenburg|Germany
HAM|Hamburg Airport|Germany
DUS|Düsseldorf Airport|Germany
CGN|Cologne Bonn Airport|Germany
STR|Stuttgart Airport|Germany
AMS|Amsterdam Schiphol|Netherlands
EIN|Eindhoven Airport|Netherlands
BRU|Brussels Airport|Belgium
CRL|Brussels South Charleroi|Belgium
LUX|Luxembourg Airport|Luxembourg
WAW|Warsaw Chopin|Poland
KRK|Kraków Airport|Poland
GDN|Gdańsk Airport|Poland
CPH|Copenhagen Airport|Denmark
BLL|Billund Airport|Denmark
ARN|Stockholm Arlanda|Sweden
GOT|Gothenburg Landvetter|Sweden
OSL|Oslo Gardermoen|Norway
BGO|Bergen Airport|Norway
TOS|Tromsø Airport|Norway
HEL|Helsinki Airport|Finland
RVN|Rovaniemi Airport, Lapland|Finland
KEF|Reykjavík Keflavík|Iceland
TLL|Tallinn Airport|Estonia
RIX|Riga Airport|Latvia
VNO|Vilnius Airport|Lithuania
RAK|Marrakesh Menara|Morocco
AGA|Agadir Al Massira|Morocco
ESU|Essaouira Airport|Morocco
CMN|Casablanca Mohammed V|Morocco
FEZ|Fes Saïss|Morocco
TNG|Tangier Airport|Morocco
TUN|Tunis Carthage|Tunisia
CAI|Cairo International|Egypt
HRG|Hurghada Airport|Egypt
SSH|Sharm El Sheikh Airport|Egypt
RMF|Marsa Alam Airport|Egypt
LXR|Luxor Airport|Egypt
AMM|Amman Queen Alia|Jordan
TLV|Tel Aviv Ben Gurion|Israel
DXB|Dubai International|United Arab Emirates
AUH|Abu Dhabi Zayed International|United Arab Emirates
MCT|Muscat International|Oman
DOH|Doha Hamad International|Qatar
NBO|Nairobi Jomo Kenyatta|Kenya
MBA|Mombasa Airport|Kenya
ZNZ|Zanzibar Airport|Tanzania
JRO|Kilimanjaro Airport|Tanzania
EBB|Entebbe Airport|Uganda
KGL|Kigali Airport|Rwanda
CPT|Cape Town International|South Africa
JNB|Johannesburg O. R. Tambo|South Africa
MRU|Mauritius Airport|Mauritius
SEZ|Seychelles Airport, Mahé|Seychelles
DSS|Dakar Blaise Diagne|Senegal
BJL|Banjul Airport|The Gambia
DEL|Delhi Indira Gandhi|India
BOM|Mumbai Airport|India
GOI|Goa Dabolim|India
GOX|Goa Manohar, Mopa|India
COK|Kochi Airport|India
TRV|Thiruvananthapuram Airport|India
MAA|Chennai Airport|India
BLR|Bengaluru Airport|India
DED|Dehradun Jolly Grant, for Rishikesh|India
DHM|Dharamshala Gaggal Airport|India
JAI|Jaipur Airport|India
UDR|Udaipur Airport|India
CMB|Colombo Bandaranaike|Sri Lanka
KTM|Kathmandu Tribhuvan|Nepal
PKR|Pokhara International|Nepal
PBH|Paro Airport|Bhutan
MLE|Malé Velana International|Maldives
DPS|Bali Denpasar, Ngurah Rai|Indonesia
LOP|Lombok International|Indonesia
CGK|Jakarta Soekarno-Hatta|Indonesia
YIA|Yogyakarta International|Indonesia
LBJ|Labuan Bajo Komodo Airport|Indonesia
BKK|Bangkok Suvarnabhumi|Thailand
DMK|Bangkok Don Mueang|Thailand
HKT|Phuket Airport|Thailand
USM|Koh Samui Airport|Thailand
CNX|Chiang Mai Airport|Thailand
KBV|Krabi Airport|Thailand
URT|Surat Thani Airport|Thailand
SGN|Ho Chi Minh City Tan Son Nhat|Vietnam
HAN|Hanoi Noi Bai|Vietnam
DAD|Da Nang Airport, for Hoi An|Vietnam
PQC|Phu Quoc Airport|Vietnam
PNH|Phnom Penh Airport|Cambodia
LPQ|Luang Prabang Airport|Laos
KUL|Kuala Lumpur International|Malaysia
LGK|Langkawi Airport|Malaysia
PEN|Penang Airport|Malaysia
SIN|Singapore Changi|Singapore
MNL|Manila Ninoy Aquino|Philippines
CEB|Cebu Mactan|Philippines
PPS|Puerto Princesa, Palawan|Philippines
HND|Tokyo Haneda|Japan
NRT|Tokyo Narita|Japan
KIX|Osaka Kansai|Japan
ICN|Seoul Incheon|South Korea
HKG|Hong Kong International|Hong Kong
SYD|Sydney Airport|Australia
MEL|Melbourne Airport|Australia
BNE|Brisbane Airport|Australia
OOL|Gold Coast Airport|Australia
BNK|Ballina Byron Airport|Australia
PER|Perth Airport|Australia
CNS|Cairns Airport|Australia
AKL|Auckland Airport|New Zealand
CHC|Christchurch Airport|New Zealand
ZQN|Queenstown Airport|New Zealand
NAN|Nadi International|Fiji
CUN|Cancún International|Mexico
TQO|Tulum International|Mexico
MEX|Mexico City International|Mexico
PVR|Puerto Vallarta Airport|Mexico
SJD|Los Cabos Airport|Mexico
PXM|Puerto Escondido Airport|Mexico
HUX|Huatulco Airport|Mexico
OAX|Oaxaca Airport|Mexico
SJO|San José Juan Santamaría|Costa Rica
LIR|Liberia Guanacaste Airport|Costa Rica
MGA|Managua Airport|Nicaragua
GUA|Guatemala City La Aurora|Guatemala
BZE|Belize City Airport|Belize
SAL|San Salvador Airport|El Salvador
PTY|Panama City Tocumen|Panama
BOG|Bogotá El Dorado|Colombia
MDE|Medellín Rionegro|Colombia
CTG|Cartagena Airport|Colombia
SMR|Santa Marta Airport|Colombia
UIO|Quito Airport|Ecuador
LIM|Lima Jorge Chávez|Peru
CUZ|Cusco Airport|Peru
SCL|Santiago Airport|Chile
EZE|Buenos Aires Ezeiza|Argentina
GIG|Rio de Janeiro Galeão|Brazil
GRU|São Paulo Guarulhos|Brazil
SSA|Salvador Airport, Bahia|Brazil
FLN|Florianópolis Airport|Brazil
BGI|Barbados Grantley Adams|Barbados
UVF|St Lucia Hewanorra|St Lucia
MBJ|Montego Bay Airport|Jamaica
PUJ|Punta Cana Airport|Dominican Republic
NAS|Nassau Airport|The Bahamas
SJU|San Juan Airport|Puerto Rico
JFK|New York JFK|United States
EWR|New York Newark|United States
BOS|Boston Logan|United States
MIA|Miami International|United States
LAX|Los Angeles International|United States
SAN|San Diego International|United States
SFO|San Francisco International|United States
DEN|Denver International|United States
PHX|Phoenix Sky Harbor|United States
AUS|Austin Airport|United States
AVL|Asheville Airport|United States
HNL|Honolulu Airport, Oahu|United States
OGG|Kahului Airport, Maui|United States
KOA|Kona Airport, Big Island|United States
LIH|Lihue Airport, Kauai|United States
YYZ|Toronto Pearson|Canada
YVR|Vancouver International|Canada
YUL|Montréal Trudeau|Canada
YYC|Calgary International|Canada`;

export type KnownAirport = { code: string; name: string; country: string };
export const AIRPORTS: KnownAirport[] = LIST.split("\n").map((l) => { const [code, name, country] = l.split("|"); return { code, name, country }; });
const plain = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Matches on code, name, town or country. The retreat's own country comes first. */
export function findAirports(q: string, country?: string | null, limit = 8): KnownAirport[] {
  const words = plain(q).split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  const home = plain(country ?? "");
  const rank = (a: KnownAirport) => (a.code.toLowerCase() === words[0] ? 0 : home && plain(a.country) === home ? 1 : 2);
  return AIRPORTS.filter((a) => { const hay = plain(`${a.code} ${a.name} ${a.country}`); return words.every((w) => hay.includes(w)); }).sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}
