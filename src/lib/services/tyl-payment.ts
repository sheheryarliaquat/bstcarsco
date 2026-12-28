'use client';

// Sends the customer to Tyl by NatWest's secure payment page for a saved booking.

export async function isTylEnabled(): Promise<boolean> {
  try {
    const res = await fetch('/api/payments/tyl/status', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = (await res.json()) as { enabled?: boolean };
    return Boolean(data.enabled);
  } catch {
    return false;
  }
}

/** Ask the site to sign the payment, then post the customer to Tyl. Resolves only on error. */
export async function startTylPayment(bookingId: string): Promise<void> {
  const res = await fetch('/api/payments/tyl/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bookingId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    url?: string;
    fields?: Record<string, string>;
    error?: { message?: string };
  };
  if (!res.ok || !data.url || !data.fields) {
    throw new Error(data.error?.message || 'Could not open the card payment page. Please try again.');
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = data.url;
  for (const [name, value] of Object.entries(data.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
