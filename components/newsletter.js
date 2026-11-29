(() => {
  const roots = [document, document.querySelector('#footer-placeholder')?.shadowRoot].filter(Boolean);
  for (const root of roots) {
    for (const form of root.querySelectorAll('[data-newsletter-form]')) {
      if (form.dataset.bound) continue;
      form.dataset.bound = 'true';
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (form.dataset.submitting) return;
        const button = form.querySelector('button[type="submit"]');
        const status = form.querySelector('[role="status"]');
        form.dataset.submitting = 'true';
        button.disabled = true;
        status.textContent = 'Sending your signup…';
        try {
          const response = await fetch(form.action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.fromEntries(new FormData(form))),
            signal: AbortSignal.timeout(15000),
          });
          const result = await response.json();
          if (!response.ok || !result.ok) throw new Error(result.error || 'Signup is unavailable right now. Please try again later.');
          status.textContent = 'Thanks! You’re on the Functional Websites email list.';
          form.reset();
        } catch (error) {
          status.textContent = error instanceof SyntaxError || error.name === 'TypeError' || error.name === 'TimeoutError'
            ? 'We couldn’t reach the signup service. Please try again later.'
            : error.message;
        } finally {
          delete form.dataset.submitting;
          button.disabled = false;
        }
      });
    }
  }
})();
