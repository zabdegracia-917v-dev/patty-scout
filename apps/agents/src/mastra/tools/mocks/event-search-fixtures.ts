/**
 * MOCK DATA — stands in for real event search until it is connected:
 *   Google Search, Eventbrite, and LinkedIn events found through Google's index
 *   (LinkedIn itself is never scraped).
 * Every tool that reads from here returns `_mock: true`. Tracked as a blocker in
 * docs/PROGRESS.md. Dates are relative to today so the sample always has upcoming events.
 */
import type { EventDetails } from '@precast/shared';

export const MOCK = true as const;

function inDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
}

export interface SearchResult extends EventDetails {
  resultId: string;
  /** Words the search engine would match on. */
  keywords: string[];
}

export function sampleSearchIndex(): SearchResult[] {
  return [
    {
      resultId: 'r-01',
      name: 'Philippine Digital Banking Summit 2027',
      url: 'https://events.example/pdbs-2027',
      source: 'google',
      eventType: 'Summit',
      industries: ['Banking', 'Fintech'],
      startsOn: inDays(34),
      endsOn: inDays(35),
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'Bankers Institute (sample)',
      ticketCost: 'PHP 18,000 per person',
      description:
        'Two days for heads of digital and CIOs of Philippine banks. Tracks on digital onboarding, fraud and open finance.',
      keywords: ['banking', 'digital', 'onboarding', 'fraud', 'summit', 'manila', 'cio'],
    },
    {
      resultId: 'r-02',
      name: 'Manila Fintech Meetup: KYC and Fraud',
      url: 'https://www.eventbrite.example/e/manila-fintech-kyc',
      source: 'eventbrite',
      eventType: 'Meetup',
      industries: ['Fintech'],
      startsOn: inDays(12),
      endsOn: null,
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'Fintech Manila community (sample)',
      ticketCost: 'Free',
      description:
        'Evening meetup for product and risk people at e-wallets and lenders. Lightning talks on KYC and fraud.',
      keywords: ['fintech', 'kyc', 'fraud', 'meetup', 'manila', 'e-wallet', 'risk'],
    },
    {
      resultId: 'r-03',
      name: 'Manila Fintech Meetup: KYC and Fraud',
      url: 'https://www.meetup.example/fintech-manila/kyc-fraud',
      source: 'google',
      eventType: 'Meetup',
      industries: ['Fintech'],
      startsOn: inDays(12),
      endsOn: null,
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'Fintech Manila community (sample)',
      ticketCost: 'Free',
      description: 'Same meetup, listed on another site.',
      keywords: ['fintech', 'kyc', 'fraud', 'meetup', 'manila'],
    },
    {
      resultId: 'r-04',
      name: 'Insurtech Asia Forum',
      url: 'https://events.example/insurtech-asia',
      source: 'google',
      eventType: 'Conference',
      industries: ['Insurance'],
      startsOn: inDays(58),
      endsOn: inDays(59),
      city: 'Singapore',
      format: 'hybrid',
      organizer: 'Insurtech Asia (sample)',
      ticketCost: 'SGD 1,200 per person (online pass SGD 250)',
      description:
        'Regional forum for insurers on claims automation, risk signals and digital distribution.',
      keywords: ['insurance', 'insurtech', 'risk', 'claims', 'conference', 'singapore'],
    },
    {
      resultId: 'r-05',
      name: 'Telco x Fintech Partnerships Roundtable',
      url: 'https://www.linkedin.com/events/sample-telco-fintech-roundtable',
      source: 'linkedin',
      eventType: 'Roundtable',
      industries: ['Telco', 'Fintech'],
      startsOn: inDays(21),
      endsOn: null,
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'A telco partnerships team (sample)',
      ticketCost: 'Invite only, free',
      description:
        'Closed-door roundtable of 25 partnership heads from telcos, banks and e-wallets. Found through Google, not LinkedIn.',
      keywords: ['telco', 'fintech', 'partnerships', 'roundtable', 'manila', 'e-wallet'],
    },
    {
      resultId: 'r-06',
      name: 'Visayas Banking and Payments Conference',
      url: 'https://www.eventbrite.example/e/visayas-banking-payments',
      source: 'eventbrite',
      eventType: 'Conference',
      industries: ['Banking'],
      startsOn: inDays(76),
      endsOn: inDays(76),
      city: 'Cebu',
      format: 'in_person',
      organizer: 'Cebu Bankers Association (sample)',
      ticketCost: 'PHP 6,500 per person',
      description:
        'Rural and thrift banks in the Visayas on payments, onboarding and branch digitization.',
      keywords: ['banking', 'payments', 'conference', 'cebu', 'rural bank', 'onboarding'],
    },
    {
      resultId: 'r-07',
      name: 'Open Finance PH Webinar Series',
      url: 'https://events.example/open-finance-ph',
      source: 'google',
      eventType: 'Webinar',
      industries: ['Banking', 'Fintech'],
      startsOn: inDays(9),
      endsOn: null,
      city: 'Online',
      format: 'online',
      organizer: 'An industry association (sample)',
      ticketCost: 'Free',
      description:
        'Monthly one-hour webinar on open finance rules and APIs. Mostly compliance staff.',
      keywords: ['open finance', 'banking', 'fintech', 'api', 'webinar', 'online'],
    },
    {
      resultId: 'r-08',
      name: 'Asia Telco Innovation Expo',
      url: 'https://events.example/asia-telco-expo',
      source: 'google',
      eventType: 'Trade show',
      industries: ['Telco'],
      startsOn: inDays(98),
      endsOn: inDays(100),
      city: 'Singapore',
      format: 'in_person',
      organizer: 'Expo organizer (sample)',
      ticketCost: 'Booth from SGD 9,000; visitor pass free',
      description:
        'Large regional trade show for telco vendors and buyers. Strong on network gear, lighter on fintech.',
      keywords: ['telco', 'trade show', 'expo', 'singapore', 'esim', 'network'],
    },
    {
      resultId: 'r-09',
      name: 'Manila Food and Beverage Expo',
      url: 'https://www.eventbrite.example/e/manila-fnb-expo',
      source: 'eventbrite',
      eventType: 'Trade show',
      industries: ['Food & beverage'],
      startsOn: inDays(40),
      endsOn: inDays(42),
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'F&B expo organizer (sample)',
      ticketCost: 'PHP 500',
      description: 'Restaurant suppliers and food brands.',
      keywords: ['food', 'beverage', 'expo', 'trade show', 'manila'],
    },
    {
      resultId: 'r-10',
      name: 'Philippine Fintech Summit 2026',
      url: 'https://events.example/ph-fintech-summit-2026',
      source: 'google',
      eventType: 'Summit',
      industries: ['Fintech', 'Banking'],
      startsOn: inDays(-20),
      endsOn: inDays(-19),
      city: 'Metro Manila',
      format: 'in_person',
      organizer: 'Fintech Alliance (sample)',
      ticketCost: 'PHP 15,000',
      description: 'Already happened this year.',
      keywords: ['fintech', 'banking', 'summit', 'manila'],
    },
    {
      resultId: 'r-11',
      name: 'Global Payments Week 2027',
      url: 'https://events.example/global-payments-week-2027',
      source: 'google',
      eventType: 'Conference',
      industries: ['Fintech', 'Banking'],
      startsOn: inDays(240),
      endsOn: inDays(243),
      city: 'Singapore',
      format: 'in_person',
      organizer: 'Payments media group (sample)',
      ticketCost: 'SGD 2,400',
      description: 'Very large payments conference, eight months away.',
      keywords: ['payments', 'fintech', 'banking', 'conference', 'singapore'],
    },
  ];
}

/** Pure: what a search would return — every result matching any word of the query. */
export function searchSample(index: SearchResult[], query: string): SearchResult[] {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9&-]+/)
    .filter((w) => w.length > 2 && !['and', 'the', 'for', 'with', 'events', 'event'].includes(w));
  return index.filter((r) => {
    const hay = [r.name, r.description, r.city, r.eventType, ...r.industries, ...r.keywords]
      .join(' ')
      .toLowerCase();
    return words.some((w) => hay.includes(w));
  });
}
