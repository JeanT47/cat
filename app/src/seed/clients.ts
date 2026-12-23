/**
 * Client list. Well-known real companies are used as clients for the internal demo (names only).
 * Fictional companies play the small clients and every "lost" or "unprofitable" story.
 * All contracts, values and staffing attached to these names are invented.
 */
import type { ClientRegion, ClientSize } from '../domain/types';

interface City {
  country: string;
  region: ClientRegion;
  tz: string;
  lat: number;
  lon: number;
}

export const CITIES: Record<string, City> = {
  Paris: { country: 'France', region: 'Europe', tz: 'Europe/Paris', lat: 48.86, lon: 2.35 },
  London: { country: 'United Kingdom', region: 'Europe', tz: 'Europe/London', lat: 51.51, lon: -0.13 },
  Frankfurt: { country: 'Germany', region: 'Europe', tz: 'Europe/Berlin', lat: 50.11, lon: 8.68 },
  Munich: { country: 'Germany', region: 'Europe', tz: 'Europe/Berlin', lat: 48.14, lon: 11.58 },
  Berlin: { country: 'Germany', region: 'Europe', tz: 'Europe/Berlin', lat: 52.52, lon: 13.4 },
  Zurich: { country: 'Switzerland', region: 'Europe', tz: 'Europe/Zurich', lat: 47.37, lon: 8.54 },
  Amsterdam: { country: 'Netherlands', region: 'Europe', tz: 'Europe/Amsterdam', lat: 52.37, lon: 4.9 },
  Madrid: { country: 'Spain', region: 'Europe', tz: 'Europe/Madrid', lat: 40.42, lon: -3.7 },
  Milan: { country: 'Italy', region: 'Europe', tz: 'Europe/Rome', lat: 45.46, lon: 9.19 },
  Rome: { country: 'Italy', region: 'Europe', tz: 'Europe/Rome', lat: 41.9, lon: 12.5 },
  Stockholm: { country: 'Sweden', region: 'Europe', tz: 'Europe/Stockholm', lat: 59.33, lon: 18.07 },
  Copenhagen: { country: 'Denmark', region: 'Europe', tz: 'Europe/Copenhagen', lat: 55.68, lon: 12.57 },
  Oslo: { country: 'Norway', region: 'Europe', tz: 'Europe/Oslo', lat: 59.91, lon: 10.75 },
  Dublin: { country: 'Ireland', region: 'Europe', tz: 'Europe/Dublin', lat: 53.35, lon: -6.26 },
  Istanbul: { country: 'Türkiye', region: 'Europe', tz: 'Europe/Istanbul', lat: 41.01, lon: 28.98 },
  'New York': { country: 'United States', region: 'North America', tz: 'America/New_York', lat: 40.71, lon: -74.0 },
  'San Francisco': { country: 'United States', region: 'North America', tz: 'America/Los_Angeles', lat: 37.77, lon: -122.42 },
  Seattle: { country: 'United States', region: 'North America', tz: 'America/Los_Angeles', lat: 47.61, lon: -122.33 },
  Chicago: { country: 'United States', region: 'North America', tz: 'America/Chicago', lat: 41.88, lon: -87.63 },
  Houston: { country: 'United States', region: 'North America', tz: 'America/Chicago', lat: 29.76, lon: -95.37 },
  Dallas: { country: 'United States', region: 'North America', tz: 'America/Chicago', lat: 32.78, lon: -96.8 },
  Washington: { country: 'United States', region: 'North America', tz: 'America/New_York', lat: 38.9, lon: -77.04 },
  Toronto: { country: 'Canada', region: 'North America', tz: 'America/Toronto', lat: 43.65, lon: -79.38 },
  'São Paulo': { country: 'Brazil', region: 'Latin America', tz: 'America/Sao_Paulo', lat: -23.55, lon: -46.63 },
  'Rio de Janeiro': { country: 'Brazil', region: 'Latin America', tz: 'America/Sao_Paulo', lat: -22.91, lon: -43.17 },
  'Mexico City': { country: 'Mexico', region: 'Latin America', tz: 'America/Mexico_City', lat: 19.43, lon: -99.13 },
  Bogotá: { country: 'Colombia', region: 'Latin America', tz: 'America/Bogota', lat: 4.71, lon: -74.07 },
  'Buenos Aires': { country: 'Argentina', region: 'Latin America', tz: 'America/Argentina/Buenos_Aires', lat: -34.6, lon: -58.38 },
  Santiago: { country: 'Chile', region: 'Latin America', tz: 'America/Santiago', lat: -33.45, lon: -70.67 },
  Dubai: { country: 'United Arab Emirates', region: 'Middle East & Africa', tz: 'Asia/Dubai', lat: 25.2, lon: 55.27 },
  Riyadh: { country: 'Saudi Arabia', region: 'Middle East & Africa', tz: 'Asia/Riyadh', lat: 24.71, lon: 46.68 },
  Johannesburg: { country: 'South Africa', region: 'Middle East & Africa', tz: 'Africa/Johannesburg', lat: -26.2, lon: 28.05 },
  'Tel Aviv': { country: 'Israel', region: 'Middle East & Africa', tz: 'Asia/Jerusalem', lat: 32.09, lon: 34.78 },
  Nairobi: { country: 'Kenya', region: 'Middle East & Africa', tz: 'Africa/Nairobi', lat: -1.29, lon: 36.82 },
  Casablanca: { country: 'Morocco', region: 'Middle East & Africa', tz: 'Africa/Casablanca', lat: 33.57, lon: -7.59 },
  Singapore: { country: 'Singapore', region: 'Asia-Pacific', tz: 'Asia/Singapore', lat: 1.35, lon: 103.82 },
  Tokyo: { country: 'Japan', region: 'Asia-Pacific', tz: 'Asia/Tokyo', lat: 35.68, lon: 139.69 },
  Seoul: { country: 'South Korea', region: 'Asia-Pacific', tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 },
  'Hong Kong': { country: 'Hong Kong', region: 'Asia-Pacific', tz: 'Asia/Hong_Kong', lat: 22.32, lon: 114.17 },
  Shanghai: { country: 'China', region: 'Asia-Pacific', tz: 'Asia/Shanghai', lat: 31.23, lon: 121.47 },
  Mumbai: { country: 'India', region: 'Asia-Pacific', tz: 'Asia/Kolkata', lat: 19.08, lon: 72.88 },
  Bangalore: { country: 'India', region: 'Asia-Pacific', tz: 'Asia/Kolkata', lat: 12.97, lon: 77.59 },
  Sydney: { country: 'Australia', region: 'Asia-Pacific', tz: 'Australia/Sydney', lat: -33.87, lon: 151.21 },
  Melbourne: { country: 'Australia', region: 'Asia-Pacific', tz: 'Australia/Melbourne', lat: -37.81, lon: 144.96 },
  Jakarta: { country: 'Indonesia', region: 'Asia-Pacific', tz: 'Asia/Jakarta', lat: -6.21, lon: 106.85 },
  'Kuala Lumpur': { country: 'Malaysia', region: 'Asia-Pacific', tz: 'Asia/Kuala_Lumpur', lat: 3.14, lon: 101.69 },
};

export interface ClientSeed {
  name: string;
  sectorId: string;
  city: string;
  size: ClientSize;
  isReal: boolean;
}

const real = (sectorId: string, size: ClientSize, entries: [string, string][]): ClientSeed[] =>
  entries.map(([name, city]) => ({ name, sectorId, city, size, isReal: true }));

export const REAL_CLIENTS: ClientSeed[] = [
  ...real('banking', 'Enterprise', [
    ['BNP Paribas', 'Paris'], ['Société Générale', 'Paris'], ['Crédit Agricole', 'Paris'], ['HSBC', 'London'],
    ['Barclays', 'London'], ['Standard Chartered', 'London'], ['Santander', 'Madrid'], ['Deutsche Bank', 'Frankfurt'],
    ['UBS', 'Zurich'], ['ING', 'Amsterdam'], ['Nordea', 'Stockholm'], ['Intesa Sanpaolo', 'Milan'],
    ['JPMorgan Chase', 'New York'], ['Citigroup', 'New York'], ['Wells Fargo', 'San Francisco'], ['Royal Bank of Canada', 'Toronto'],
    ['Itaú Unibanco', 'São Paulo'], ['Bancolombia', 'Bogotá'], ['DBS Bank', 'Singapore'], ['Mizuho', 'Tokyo'],
    ['Commonwealth Bank', 'Sydney'], ['Emirates NBD', 'Dubai'], ['Standard Bank', 'Johannesburg'], ['Kookmin Bank', 'Seoul'],
  ]),
  ...real('insurance', 'Enterprise', [
    ['AXA', 'Paris'], ['Allianz', 'Munich'], ['Zurich Insurance', 'Zurich'], ['Generali', 'Milan'], ['Aviva', 'London'],
    ['Prudential', 'London'], ['MetLife', 'New York'], ['Swiss Re', 'Zurich'], ['Munich Re', 'Munich'], ['AIA', 'Hong Kong'],
    ['Manulife', 'Toronto'], ['Sompo', 'Tokyo'], ['Mapfre', 'Madrid'], ['QBE', 'Sydney'],
  ]),
  ...real('energy', 'Enterprise', [
    ['TotalEnergies', 'Paris'], ['EDF', 'Paris'], ['Engie', 'Paris'], ['Shell', 'London'], ['BP', 'London'],
    ['Equinor', 'Oslo'], ['Enel', 'Rome'], ['Eni', 'Rome'], ['Iberdrola', 'Madrid'], ['ExxonMobil', 'Houston'],
    ['Chevron', 'Houston'], ['Saudi Aramco', 'Riyadh'], ['Petrobras', 'Rio de Janeiro'], ['Ørsted', 'Copenhagen'],
  ]),
  ...real('public', 'Enterprise', [
    ['Thales', 'Paris'], ['Safran', 'Paris'], ['Naval Group', 'Paris'], ['BAE Systems', 'London'], ['Leonardo', 'Rome'],
    ['Lockheed Martin', 'Washington'], ['RTX', 'Washington'], ['Saab', 'Stockholm'], ['ST Engineering', 'Singapore'], ['Rafael', 'Tel Aviv'],
  ]),
  ...real('healthcare', 'Enterprise', [
    ['Sanofi', 'Paris'], ['Novartis', 'Zurich'], ['Roche', 'Zurich'], ['AstraZeneca', 'London'], ['GSK', 'London'],
    ['Pfizer', 'New York'], ['Johnson & Johnson', 'New York'], ['Novo Nordisk', 'Copenhagen'], ['Bayer', 'Frankfurt'],
    ['Merck KGaA', 'Frankfurt'], ['Takeda', 'Tokyo'], ['Teva', 'Tel Aviv'], ['Philips', 'Amsterdam'], ['Siemens Healthineers', 'Munich'],
  ]),
  ...real('retail', 'Enterprise', [
    ['Carrefour', 'Paris'], ['LVMH', 'Paris'], ['Tesco', 'London'], ['Inditex', 'Madrid'], ['H&M', 'Stockholm'],
    ['Zalando', 'Berlin'], ['Amazon', 'Seattle'], ['Walmart', 'Dallas'], ['Mercado Libre', 'Buenos Aires'], ['Coupang', 'Seoul'],
    ['Flipkart', 'Bangalore'], ['Sea Group', 'Singapore'], ['Woolworths', 'Sydney'], ['Alibaba', 'Shanghai'], ['Falabella', 'Santiago'],
  ]),
  ...real('telecom', 'Enterprise', [
    ['Orange', 'Paris'], ['Vodafone', 'London'], ['Telefónica', 'Madrid'], ['Deutsche Telekom', 'Frankfurt'], ['AT&T', 'Dallas'],
    ['Verizon', 'New York'], ['Singtel', 'Singapore'], ['Telstra', 'Melbourne'], ['América Móvil', 'Mexico City'], ['MTN', 'Johannesburg'],
    ['e&', 'Dubai'], ['Reliance Jio', 'Mumbai'], ['Telenor', 'Oslo'], ['NTT', 'Tokyo'], ['SK Telecom', 'Seoul'],
  ]),
  ...real('industry', 'Enterprise', [
    ['Siemens', 'Munich'], ['Schneider Electric', 'Paris'], ['Saint-Gobain', 'Paris'], ['Renault', 'Paris'], ['Airbus', 'Paris'],
    ['ABB', 'Zurich'], ['Maersk', 'Copenhagen'], ['Caterpillar', 'Chicago'], ['Boeing', 'Chicago'], ['Hitachi', 'Tokyo'],
    ['Samsung Electronics', 'Seoul'], ['Tata Steel', 'Mumbai'], ['Vale', 'Rio de Janeiro'], ['Toyota', 'Tokyo'], ['Volkswagen', 'Berlin'],
  ]),
];

const fiction = (sectorId: string, size: ClientSize, entries: [string, string][]): ClientSeed[] =>
  entries.map(([name, city]) => ({ name, sectorId, city, size, isReal: false }));

/** Invented companies: small and mid-sized clients, and all lost / unprofitable stories. */
export const FICTIONAL_CLIENTS: ClientSeed[] = [
  ...fiction('banking', 'Mid-market', [['Quillon Bank', 'Dublin'], ['Tavira Credit Union', 'Madrid'], ['Brightfield Savings', 'Chicago']]),
  ...fiction('insurance', 'Mid-market', [['Marlow Assurance', 'London'], ['Cordero Seguros', 'Mexico City'], ['Halden Mutual', 'Oslo']]),
  ...fiction('energy', 'Mid-market', [['Verdant Grid Partners', 'Houston'], ['Solvik Renewables', 'Copenhagen'], ['Kestrel Power', 'Jakarta']]),
  ...fiction('public', 'Mid-market', [['Northgate Digital Agency', 'London'], ['Ministry of Transport (demo)', 'Nairobi'], ['Ardenne Regional Council', 'Paris']]),
  ...fiction('healthcare', 'Mid-market', [['Lumora Health', 'Toronto'], ['Cestria Labs', 'Zurich'], ['Orion MedTech', 'Tel Aviv']]),
  ...fiction('retail', 'SMB', [['Bramble & Finch', 'London'], ['Kōzen Marketplace', 'Tokyo'], ['Mercato Aurelia', 'Milan'], ['Pixel Pantry', 'San Francisco']]),
  ...fiction('telecom', 'Mid-market', [['Velantis Mobile', 'Casablanca'], ['Skyreach Networks', 'Kuala Lumpur'], ['Tellura Fibre', 'Santiago']]),
  ...fiction('industry', 'SMB', [['Ostland Precision', 'Munich'], ['Harrow Castings', 'London'], ['Nakamura Fastener', 'Tokyo'], ['Blue Mesa Robotics', 'Seattle']]),
  ...fiction('banking', 'SMB', [['Penrose Payments', 'Singapore'], ['Alder Wealth', 'Zurich']]),
  ...fiction('healthcare', 'SMB', [['Wren Diagnostics', 'Sydney'], ['Salvia Clinics', 'Bogotá']]),
];
