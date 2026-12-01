import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Resend email provider', () => {
  it('sends through Resend when configured, even if Brevo is also configured', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-test-key');
    vi.stubEnv('BREVO_API_KEY', 'brevo-test-key');
    vi.stubEnv('MAIL_FROM', 'FOCUSLY <mail@example.com>');
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const { mailEnabled, sendMail } = await import('../src/services/mail');
    await sendMail('user@example.com', 'Reset password', '<p>Reset link</p>');

    expect(mailEnabled()).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: { authorization: 'Bearer resend-test-key', 'content-type': 'application/json' },
        body: JSON.stringify({
          from: 'FOCUSLY <mail@example.com>',
          to: ['user@example.com'],
          subject: 'Reset password',
          html: '<p>Reset link</p>',
        }),
      }),
    );
  });

  it('surfaces provider errors instead of silently falling back', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-test-key');
    vi.stubEnv('BREVO_API_KEY', 'brevo-test-key');
    const fetchMock = vi.fn().mockResolvedValue(new Response('invalid API key', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const { sendMail } = await import('../src/services/mail');
    await expect(sendMail('user@example.com', 'Reset password', '<p>Reset link</p>')).rejects.toThrow('Resend 401');
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
