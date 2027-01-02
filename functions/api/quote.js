import { sendEmail, escapeHtml } from '../_utils/email.js';
import { HOURLY_RATE, estimateQuote, itemizedWork, compareRenewal, websiteAddress } from '../../get-a-quote/estimate.js';
import { handleOptions, json } from '../_utils/http.js';

const OWNER_EMAIL = 'cooper@functionalwebsites.com';
const ALLOWED_SERVICES = new Set([
  'simple-clone',
  'new-static-site',
  'rebuild-existing-site',
  'custom-templates-blocks',
  'custom-system',
]);

function clean(value, max = 1000) {
  return String(value || '').trim().slice(0, max);
}

function asArray(value) {
  return Array.isArray(value) ? value.map(item => clean(item, 120)).filter(Boolean) : [];
}

function money(value) {
  return `$${value.toLocaleString('en-US')}`;
}

function serviceLabel({service: value, easyToEdit}) {
  if (value === 'simple-clone' && easyToEdit) return 'Website move with code cleanup';
  return {
    'simple-clone': 'Move my website — $300',
    'new-static-site': 'New static website',
    'rebuild-existing-site': 'Rebuild an existing site',
    'custom-templates-blocks': 'Custom builder templates or blocks',
    'custom-system': 'Larger custom system',
  }[value] || value || 'Not specified';
}

function optionLabel(value, labels) {
  return labels[value] || value || 'Not specified';
}

function featureLabels(features) {
  const labels = {
    'contact-form': 'Contact form',
    blog: 'Blog/articles',
    payments: 'Payments or checkout',
    booking: 'Booking/scheduling',
    'deploy-hosting': 'Hosting/deployment help',
    'custom-code': 'Custom code/workflows',
  };

  return features.map(feature => labels[feature] || feature).join(', ');
}

function fieldRows(data, estimate, comparison) {
  if (comparison) {
    return [
      ['Website', data.existingUrl],
      ['Current bill', comparison.billLabel],
      ['New annual costs', comparison.annualLabel],
      ['Extra setup', comparison.extraLabel],
      ['Three years on the current plan', comparison.stay],
      ['Three years after moving', comparison.move],
      ['Three-year estimate', comparison.headline],
      ['Payback', comparison.payback],
      ['Email', data.email],
      ['Phone', clean(data.phone, 80)],
      ['What needs to keep working', clean(data.notes, 2400)],
    ].filter(([,value]) => value).map(([label,value]) => ({ label, value }));
  }
  const contentLabels = {
    ready: 'I have most content ready',
    'some-ready': 'Some content is ready',
    'needs-writing': 'I need writing/content help',
  };
  const designLabels = {
    'has-brand': 'I have brand/design direction',
    'some-direction': 'I have some examples',
    'needs-design': 'I need design direction',
  };
  const timelineLabels = {
    flexible: 'Flexible',
    soon: 'Soon, but not urgent',
    rush: 'Rush / urgent',
  };
  const budgetLabels = {
    '1500-3000': '$1,500-$3,000',
    '3000-6000': '$3,000-$6,000',
    '6000-12000': '$6,000-$12,000',
    '12000-plus': '$12,000+',
  };

  const features = asArray(data.features);
  const rows = [
    ['Name', clean(data.name, 160)],
    ['Email', clean(data.email, 220)],
    ['Phone', clean(data.phone, 80)],
    ['Business / Project', clean(data.business, 180)],
    ['Service', serviceLabel(data)],
    ['Organize website code for easier editing', data.easyToEdit ? 'Yes' : 'No'],
    ['Pages', clean(data.pages, 20)],
    ['Existing URL', clean(data.existingUrl, 300)],
    ['Content status', optionLabel(clean(data.contentStatus, 120), contentLabels)],
    ['Design / brand status', optionLabel(clean(data.designStatus, 120), designLabels)],
    ['Timeline', optionLabel(clean(data.timeline, 120), timelineLabels)],
    ['Budget range', optionLabel(clean(data.budget, 120), budgetLabels)],
    ['Features', featureLabels(features) || 'None selected'],
    ['Notes', clean(data.notes, 2400)],
    ['Rough estimate', estimate.hoursHigh
      ? `${estimate.hoursLow}-${estimate.hoursHigh} hours (${money(estimate.priceLow)}-${money(estimate.priceHigh)})`
      : estimate.hoursLow
        ? `${estimate.hoursLow}+ hours (${money(estimate.priceLow)}+)`
        : money(estimate.priceLow)],
  ];

  return rows.map(([label, value]) => ({ label, value: value || 'Not provided' }));
}

function estimateText(estimate) {
  if (estimate.tier === 'simple-clone') {
    return `${estimate.label}: flat ${money(estimate.priceLow)} to move the agreed pages to free static hosting. Edits, code cleanup, and feature setup are extra at $150/hour.`;
  }

  if (estimate.hoursHigh) {
    return `${estimate.label}: ${estimate.hoursLow}-${estimate.hoursHigh} hours at $${HOURLY_RATE}/hour, roughly ${money(estimate.priceLow)}-${money(estimate.priceHigh)}.`;
  }
  return `${estimate.label}: ${estimate.hoursLow}+ hours at $${HOURLY_RATE}/hour, starting around ${money(estimate.priceLow)}. I’ll review this personally before giving a real quote.`;
}

function buildEmailContent(data, estimate, rows) {
  const rowsText = rows.map(row => `${row.label}: ${row.value}`).join('\n');
  const escapedRows = rows.map(row => `
    <tr>
      <th style="text-align:left;padding:8px 10px;border-bottom:1px solid #10100d;width:34%;">${escapeHtml(row.label)}</th>
      <td style="padding:8px 10px;border-bottom:1px solid #10100d;">${escapeHtml(row.value)}</td>
    </tr>
  `).join('');

  if (data.renewal) {
    const intro = 'I’ll check what can move, what you’d still pay for and whether I’d keep your current plan. Please keep the site online until we’ve checked everything. — Cooper';
    const note = 'This automatic estimate assumes unchanged rates and a move at renewal. I’ll confirm eligibility and pricing before any work begins.';
    const html = `<h1>Website renewal check</h1><p>${escapeHtml(intro)}</p>
      <table>${escapedRows}</table><p>${escapeHtml(estimate.summary)}</p><p>${escapeHtml(note)}</p>`;
    return {
      owner: { subject: 'Website renewal check', text: rowsText, html },
      customer: {
        subject: 'Your website renewal check · Functional Websites',
        text: [intro, rowsText, estimate.summary, note].join('\n\n'), html,
      },
    };
  }

  const work = itemizedWork(estimate);
  const requesterName = clean(data.name, 160) || 'there';
  const workText = work.map(item => `- ${item}`).join('\n');
  const escapedWork = work.map(item => `<li>${escapeHtml(item)}</li>`).join('');
  const ownerSubject = `Quote request: ${serviceLabel(data)}`;
  const customerSubject = 'Functional Websites quote request received';

  const ownerText = [
    'New Functional Websites quote request',
    '',
    rowsText,
    '',
    'Itemized work estimate:',
    workText,
  ].join('\n');

  const customerText = [
    `Hi ${requesterName},`,
    '',
    'Thanks for requesting a quote from Functional Websites. This is an automatic recap of what you sent.',
    '',
    estimateText(estimate),
    '',
    'Typical work included:',
    workText,
    '',
    'Your request:',
    rowsText,
    '',
    'This is a rough estimate, not a final quote. Cooper will review your request and follow up.',
  ].join('\n');

  const sharedHtml = `
    <div style="font-family:monospace;max-width:720px;margin:0 auto;color:#000;line-height:1.55;">
      <div style="background:#fff;padding:20px;">
        <h1 style="margin:0 0 10px;color:#000;">Quote Request</h1>
        <p style="margin:0 0 16px;"><strong>${escapeHtml(estimateText(estimate))}</strong></p>
        <h2 style="font-size:18px;margin:18px 0 8px;">Typical work included</h2>
        <ul>${escapedWork}</ul>
        <h2 style="font-size:18px;margin:18px 0 8px;">Request details</h2>
        <table style="border-collapse:collapse;width:100%;background:#fff;">${escapedRows}</table>
      </div>
    </div>
  `;

  return {
    owner: { subject: ownerSubject, text: ownerText, html: sharedHtml },
    customer: {
      subject: customerSubject,
      text: customerText,
      html: sharedHtml.replace('Quote Request', `Thanks, ${escapeHtml(requesterName)}`),
    },
  };
}

export async function onRequest(context) {
  const optionsResponse = handleOptions(context.request);
  if (optionsResponse) return optionsResponse;

  if (context.request.method !== 'POST') {
    return json({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const data = await context.request.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return json({ ok: false, error: 'Please send the form again.' }, 400);
    }
    if (clean(data.company)) return json({ ok: true });

    const email = clean(data.email, 220);
    const phone = clean(data.phone, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ ok: false, error: 'A valid email is required.' }, 400);
    }
    if (phone && phone.replace(/\D/g, '').length < 10) {
      return json({ ok: false, error: 'Enter a phone number with at least 10 digits or leave it blank.' }, 400);
    }
    if (!ALLOWED_SERVICES.has(clean(data.service))) {
      return json({ ok: false, error: 'Please choose a service.' }, 400);
    }

    data.email = email;
    data.service = clean(data.service);
    data.features = asArray(data.features);
    data.easyToEdit = data.easyToEdit === true;
    let comparison;
    if (data.service === 'simple-clone' && !data.easyToEdit) {
      data.existingUrl = websiteAddress(data.existingUrl);
      if (!data.existingUrl) return json({ ok: false, error: 'Enter a website address like example.com.' }, 400);
      comparison = compareRenewal(data.renewal);
      if (!comparison) {
        return json({ ok: false, error: 'Check the renewal amount, billing period and extra costs.' }, 400);
      }
    } else {
      delete data.renewal;
    }
    const estimate = estimateQuote(data);
    const rows = fieldRows(data, estimate, comparison);
    const content = buildEmailContent(data, estimate, rows);

    await Promise.all([
      sendEmail(context.env, { to: OWNER_EMAIL, ...content.owner }),
      sendEmail(context.env, { to: email, ...content.customer }),
    ]);

    return json({
      ok: true,
      estimate: {
        label: estimate.label,
        summary: estimate.summary,
        hoursLow: estimate.hoursLow,
        hoursHigh: estimate.hoursHigh,
        priceLow: estimate.priceLow,
        priceHigh: estimate.priceHigh,
        itemizedWork: itemizedWork(estimate),
      },
    });
  } catch (error) {
    console.error('Quote request failed:', error);
    return json({ ok: false, error: 'Quote request failed. Please email cooper@functionalwebsites.com directly.' }, 500);
  }
}
