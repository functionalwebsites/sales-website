import { compareRenewal, estimateQuote, itemizedWork, websiteAddress } from './estimate.js';

const form = document.querySelector('#quote-form');
const fields = form.elements;
const project = form.querySelector('#project');
const review = form.querySelector('#review');
const status = form.querySelector('#quote-status');
const send = form.querySelector('[type=submit]');
const calculator = form.querySelector('[data-calculator]');

// One calculator for the move page and the shorter path through the quote form.
calculator.innerHTML = `
  <div class="renewal-inputs">
    <p>Enter the renewal price. Skip costs you’ll pay either way, like your domain.</p>
    <div class="bill-fields">
      <div class="quote-field">
        <label for="bill">Current bill ($)</label>
        <input id="bill" name="bill" type="number" min="0" max="9999999.99" step=".01" inputmode="decimal" placeholder="e.g. 20" required>
      </div>
      <div class="quote-field">
        <label for="period">Billed</label>
        <select id="period" name="period">
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>
    </div>
    <details>
      <summary>Include extra costs</summary>
      <p class="small">Add any new charges for hosting, email, forms or bookings. For example, my optional hosting help costs $60 a year.</p>
      <div class="quote-field">
        <label for="ongoing">New costs per year ($)</label>
        <input id="ongoing" name="ongoing" type="number" min="0" max="9999999.99" step=".01" inputmode="decimal" value="0" required>
      </div>
      <div class="quote-field">
        <label for="extra">Setup beyond the $300 move ($)</label>
        <input id="extra" name="extra" type="number" min="0" max="9999999.99" step=".01" inputmode="decimal" value="0" required>
      </div>
    </details>
    <p class="small">Only “Send to Cooper” shares your numbers.</p>
  </div>
  <div class="renewal-math">
    <output for="bill period ongoing extra" aria-live="polite" aria-atomic="true"></output>
    <p class="small">Assumes a $300 move at renewal and steady prices. Yearly costs are spread over 12 months. Free plans have limits.</p>
    <button type="button" data-reset-costs>Reset example</button>
  </div>`;

const output = calculator.querySelector('output');
const isMove = () => fields.service.value === 'simple-clone';
const costs = () => ({
  bill: fields.bill.value,
  period: fields.period.value,
  extra: fields.extra.value,
  ongoing: fields.ongoing.value,
});

function renderSavings() {
  const inputs = costs();
  const example = !inputs.bill && !fields.bill.validity.badInput;
  if (example) inputs.bill = inputs.period === 'monthly' ? '20' : '240';
  const result = compareRenewal(inputs);
  if (!result) {
    output.textContent = 'Check the dollar amounts. Enter zero or more, with up to two decimal places.';
    return;
  }
  // The example never fills the required bill field or gets sent as a real bill.
  const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  output.replaceChildren(
    line('span', (example ? 'Example at ' : 'At ') + result.billLabel),
    line('strong', result.headline),
    line('span', 'Stay on your plan · ' + result.stay),
    line('span', 'Move your site · ' + result.move),
    line('span', result.payback)
  );
}

function requestData() {
  const values = new FormData(form);
  const { name, business, pages, contentStatus, designStatus, timeline, budget, email, phone, company, notes, existingUrl, service } = Object.fromEntries(values);
  const contact = { email, phone, company, notes, existingUrl: websiteAddress(existingUrl) };
  if (isMove()) return { ...contact, service, renewal: costs() };
  return {
    ...contact, service: service === 'cleanup' ? 'simple-clone' : service, easyToEdit: service === 'cleanup',
    name, business, pages, contentStatus, designStatus, timeline, budget, features: values.getAll('features'),
  };
}

function renderProject() {
  const estimate = estimateQuote(requestData());
  const prices = [estimate.priceLow, estimate.priceHigh].filter(Boolean).map(price => '$' + price.toLocaleString('en-US'));
  document.querySelector('#quote-price').textContent = prices.join('–') + (estimate.priceHigh ? '' : '+');
  document.querySelector('#quote-hours').textContent = estimate.summary;
  document.querySelector('#quote-summary').textContent = 'I’ll confirm the scope, price and launch date before work begins.';
  document.querySelector('#quote-work-list').replaceChildren(...itemizedWork(estimate).map(text =>
    Object.assign(document.createElement('li'), { textContent: text })
  ));
}

function chooseService() {
  if (project) {
    const renewal = form.querySelector('#renewal');
    const empty = !fields.service.value;
    renewal.hidden = renewal.disabled = !isMove();
    project.hidden = project.disabled = empty || isMove();
    review.hidden = empty;
    form.querySelector('.quote-start').hidden = !empty;
    fields.existingUrl.required = isMove();
    document.querySelector('#url-optional').hidden = isMove();
    document.querySelector('#notes-label').textContent = isMove() ? 'What needs to keep working? (optional)' : 'Project notes (optional)';
    fields.notes.placeholder = isMove() ? 'Bookings, a quote form, email…' : 'What should customers be able to do?';
    document.querySelector('#review-info').textContent = isMove()
      ? 'I’ll check what can move, what would still cost money and when I’d stay put.'
      : 'I’ll review your project, confirm the work involved and follow up by email.';
    if (empty) return;
  }
  send.textContent = isMove() ? 'Send to Cooper' : 'Send quote request';
  if (isMove()) renderSavings();
  else renderProject();
}

calculator.querySelector('[data-reset-costs]').addEventListener('click', () => {
  fields.bill.value = '';
  fields.period.value = 'monthly';
  fields.extra.value = fields.ongoing.value = '0';
  status.textContent = '';
  renderSavings();
  fields.bill.focus();
});
calculator.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('input')) event.preventDefault();
});
calculator.addEventListener('invalid', event => {
  const details = event.target.closest('details');
  if (details) details.open = true;
}, true);

form.addEventListener('input', event => {
  if (!send.disabled) status.textContent = '';
  event.target.setCustomValidity?.('');
  if (calculator.contains(event.target)) renderSavings();
  else if (project?.contains(event.target)) renderProject();
});
fields.service.addEventListener('change', chooseService);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (send.disabled) return;
  const data = requestData();
  if ((isMove() || fields.existingUrl.value.trim()) && !data.existingUrl) {
    fields.existingUrl.setCustomValidity('Enter a website address like example.com.');
  }
  if (data.phone.trim() && data.phone.replace(/\D/g, '').length < 10) {
    fields.phone.setCustomValidity('Enter at least 10 digits or leave the phone number blank.');
  }
  if (!form.reportValidity()) return;
  send.disabled = true;
  status.textContent = 'Sending…';
  try {
    const response = await fetch('/api/quote', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    const result = await response.json();
    status.textContent = response.ok && result.ok
      ? 'Sent. Check your email for the recap. I’ll follow up personally.'
      : result.error || 'Couldn’t send your request. Please email cooper@functionalwebsites.com.';
  } catch {
    status.textContent = 'Couldn’t send your request. Please email cooper@functionalwebsites.com.';
  } finally {
    send.disabled = false;
    if (!form.closest('[hidden]')) status.scrollIntoView({ block: 'nearest' });
  }
});

if (project) {
  const params = new URLSearchParams(location.search);
  const service = params.get('service');
  if (Array.from(fields.service.options).some(option => option.value === service)) {
    fields.service.value = service === 'simple-clone' && params.get('easyToEdit') === 'yes' ? 'cleanup' : service;
  }
}
chooseService();
form.hidden = false;
window.addEventListener('pageshow', event => { if (event.persisted) chooseService(); });
