// The live quote, emailed recap and renewal calculator use the same prices.
export const HOURLY_RATE = 150;
export const MOVE_PRICE = 300;

export function estimateQuote(data) {
  const service = data.service;
  const pages = Number(data.pages || 1);
  const features = data.features || [];
  const contentStatus = data.contentStatus;
  const designStatus = data.designStatus;
  const timeline = data.timeline;
  const easyToEdit = Boolean(data.easyToEdit);

  if (service === 'simple-clone' && !easyToEdit) {
    return {
      tier: 'simple-clone',
      label: 'Website move',
      hoursLow: null,
      hoursHigh: null,
      priceLow: MOVE_PRICE,
      priceHigh: null,
      summary: `A $${MOVE_PRICE} move covers the agreed pages on a suitable free plan. Edits and setup for features cost $${HOURLY_RATE}/hour.`,
    };
  }

  let score = 0;
  if (service === 'new-static-site') score += 2;
  if (service === 'rebuild-existing-site') score += 3;
  if (service === 'simple-clone' && easyToEdit) score += 3;
  if (service === 'custom-templates-blocks') score += 3;
  if (service === 'custom-system') score += 8;

  if (pages >= 4) score += 2;
  if (pages >= 8) score += 3;
  if (pages >= 15) score += 6;
  if (features.includes('contact-form')) score += 1;
  if (features.includes('blog')) score += 2;
  if (features.includes('payments')) score += 4;
  if (features.includes('booking')) score += 3;
  if (features.includes('deploy-hosting')) score += 2;
  if (features.includes('custom-code')) score += 6;
  if (contentStatus === 'needs-writing') score += 3;
  if (designStatus === 'needs-design') score += 3;
  if (timeline === 'rush') score += 2;

  if (score >= 11) {
    return {
      tier: 'large',
      label: 'Large custom project',
      hoursLow: 100,
      hoursHigh: null,
      priceLow: HOURLY_RATE * 100,
      priceHigh: null,
      summary: '100+ hours. This needs a custom review before a real quote.',
    };
  }

  if (score >= 6) {
    return {
      tier: 'medium',
      label: 'Medium website project',
      hoursLow: 40,
      hoursHigh: 80,
      priceLow: HOURLY_RATE * 40,
      priceHigh: HOURLY_RATE * 80,
      summary: 'Roughly 40-80 hours for a medium build.',
    };
  }

  return {
    tier: 'basic',
    label: 'Basic website project',
    hoursLow: 10,
    hoursHigh: 25,
    priceLow: HOURLY_RATE * 10,
    priceHigh: HOURLY_RATE * 25,
    summary: 'Roughly 10-25 hours for a basic static site.',
  };
}

export function itemizedWork(estimate) {
  if (estimate.tier === 'simple-clone') {
    return [
      'Move the agreed pages to free static hosting',
      'Preserve the current look, content, and page structure as closely as practical',
      'Collect and organize the copied assets',
      'Basic mobile and desktop spot check',
      'A copy of your files and access to your new hosting account',
    ];
  }

  const base = [
    'A plan for what customers need to do on your site',
    'Page layout using your words and photos',
    'Design for phones and larger screens',
    'A working preview for you to review',
    'Page titles, descriptions and social sharing checks',
    'Testing, your site files and help going live',
  ];

  if (estimate.tier !== 'basic') {
    base.splice(4, 0, 'Custom sections, integrations, or reusable templates');
  }

  if (estimate.tier === 'large') {
    base.splice(1, 0, 'Technical planning for custom workflows or complex requirements');
  }

  return base;
}

// Accept the short address people say out loud. Never fetch the submitted URL.
export function websiteAddress(raw) {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value || value.length > 300 || /[\s\\]/.test(value)) return '';
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : 'https://' + value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        !url.hostname.includes('.') || url.hostname.split('.').some(part => !/^[a-z0-9-]+$/i.test(part))) return '';
    return url.href;
  } catch {
    return '';
  }
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd = cents => dollars.format(cents / 100).replace(/\.00$/, '');

function cents(input) {
  if (!['number', 'string'].includes(typeof input) || !String(input).trim()) return NaN;
  const amount = Number(input);
  const result = Math.round(amount * 100);
  return amount >= 0 && amount <= 9999999.99 && result / 100 === amount ? result : NaN;
}

export function compareRenewal(input) {
  if (!input || !['monthly', 'yearly'].includes(input.period)) return null;
  const bill = cents(input.bill);
  const annual = cents(input.ongoing);
  const extra = cents(input.extra);
  if (![bill, annual, extra].every(Number.isFinite)) return null;
  const monthly = input.period === 'monthly';
  const old = bill * (monthly ? 12 : 1);
  const setup = MOVE_PRICE * 100 + extra;
  const gap = old - annual;
  const savings = gap * 3 - setup;
  const months = gap > 0 ? Math.ceil(12 * setup / gap) : null;
  return {
    billLabel: usd(bill) + (monthly ? ' per month' : ' per year'),
    annualLabel: usd(annual),
    extraLabel: usd(extra),
    stay: usd(old * 3),
    move: usd(setup + annual * 3),
    headline: savings === 0 ? 'Even after three years'
      : usd(Math.abs(savings)) + (savings > 0 ? ' saved' : ' extra') + ' over three years',
    payback: months
      ? 'The move pays for itself in about ' + months.toLocaleString('en-US') + (months === 1 ? ' month.' : ' months.')
      : 'Moving won’t pay for itself at these rates. If saving money is the goal, I’d stay put.',
  };
}
