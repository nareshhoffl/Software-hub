import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import type { SiteSettings } from '../types.ts';
import { api } from '../lib/api.ts';

export type InfoPageType = 'about' | 'contact' | 'privacy' | 'terms';

interface InfoPageProps {
  page: InfoPageType;
  settings: SiteSettings;
  onBack: () => void;
}

const META: Record<InfoPageType, { title: string; subtitle: string }> = {
  about: { title: 'About Us', subtitle: 'How we curate and verify every listing.' },
  contact: { title: 'Contact Us', subtitle: 'Report a broken link, request an update, or submit software.' },
  privacy: { title: 'Privacy Policy', subtitle: 'How Software Hub handles visitor and contact information.' },
  terms: { title: 'Terms of Service', subtitle: 'Terms governing software discovery and downloads.' },
};

export function InfoPage({ page, settings, onBack }: InfoPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bodyContent =
    page === 'about'
      ? settings.aboutContent
      : page === 'contact'
        ? settings.contactContent
        : page === 'privacy'
          ? settings.privacyContent
          : settings.termsContent;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.submitContact({ name, email, subject, message });
      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <button
        type="button"
        onClick={onBack}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to {settings.siteName}</span>
      </button>

      <header className="mb-10 space-y-2 border-b border-slate-800/80 pb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
          {META[page].title}
        </h1>
        <p className="text-base text-slate-400">{META[page].subtitle}</p>
      </header>

      <div className="space-y-5 text-base leading-relaxed text-slate-300">
        {bodyContent.split(/\n+/).map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>

      {page === 'contact' && (
        <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-4 space-y-4 rounded-xl border border-slate-800 bg-[#0B0F17] p-6 h-fit">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/15 text-blue-400">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-white">Editorial Desk</h2>
              <p className="mt-1 text-sm text-slate-400">
                {settings.contactEmail || 'Use the inquiry form to reach our administrators.'}
              </p>
            </div>
          </div>

          <div className="md:col-span-8 rounded-xl border border-slate-800 bg-[#0B0F17] p-6">
            {submitted ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-10 w-10 text-blue-400" />
                <h2 className="font-display text-lg font-semibold text-white">Message received</h2>
                <p className="text-sm text-slate-400">
                  Thank you for contacting {settings.siteName}. An administrator will review your message shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:text-white cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-white">Send a Message</h2>

                {error && (
                  <p role="alert" className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-sm text-red-200">
                    {error}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Subject
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    minLength={3}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Broken link report or software submission"
                    className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    minLength={10}
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none resize-y"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
