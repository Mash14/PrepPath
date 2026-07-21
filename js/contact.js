// ============================================
// CONTACT.JS — Contact form logic
// Used by: contact.html only
// ============================================

function handleContactSubmit(event) {
  event.preventDefault();

  const name = document.getElementById('cf-name').value.trim();
  const email = document.getElementById('cf-email').value.trim();
  const message = document.getElementById('cf-message').value.trim();
  const btn = document.getElementById('cf-submit');

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!name || !email || !message) {
    showFormStatus('Please fill in all fields before sending.', 'error');
    return;
  }

  if (!emailPattern.test(email)) {
    showFormStatus('Please enter a valid email address.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Sending…';

  // Replace the URL below with your real Formspree endpoint
  fetch('https://formspree.io/f/mnjedzbz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ name, email, message })
  })
    .then(response => {
      if (response.ok) {
        showFormStatus("Thanks — your message has been sent. I'll get back to you shortly.", 'success');
        document.getElementById('contactForm').reset();
      } else {
        showFormStatus('Something went wrong sending your message. Please try again or email directly.', 'error');
      }
    })
    .catch(() => {
      showFormStatus('Something went wrong sending your message. Please try again or email directly.', 'error');
    })
    .finally(() => {
      btn.disabled = false;
      btn.textContent = 'Send Message';
    });
}

function showFormStatus(msg, type) {
  const statusEl = document.getElementById('formStatus');
  statusEl.textContent = msg;
  statusEl.className = 'form-status ' + type;
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('contactForm');
  if (form) form.addEventListener('submit', handleContactSubmit);
});