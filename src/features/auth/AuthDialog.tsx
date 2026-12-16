import { useState, type FormEvent } from 'react';
import { Button, Dialog, Field, Input, Segmented, useToast } from '@/components/ui';
import { HANDLE_PATTERN, isEmailRateLimit, signIn, signUp } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { STARTING_SB } from '@/lib/config';
import { num } from '@/lib/format';
import { BrandImage } from '@/app/layout/BrandImage';
import type { AuthMode } from './auth-context';

const COPY: Record<AuthMode, { title: string; subtitle: string; submit: string }> = {
  create: {
    title: 'Create your free account',
    subtitle: `You start with ${num(STARTING_SB, 0)} SMUSBucks of play money.`,
    submit: 'Create account',
  },
  login: {
    title: 'Welcome back',
    subtitle: 'Sign in to trade, sell notes and see your portfolio.',
    submit: 'Sign in',
  },
};

export function AuthDialog({
  mode,
  onModeChange,
  onClose,
}: {
  mode: AuthMode | null;
  onModeChange: (mode: AuthMode) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={mode !== null} onClose={onClose} size="sm" labelledBy="auth-title">
      {mode && <AuthForm mode={mode} onModeChange={onModeChange} onDone={onClose} />}
    </Dialog>
  );
}

function AuthForm({
  mode,
  onModeChange,
  onDone,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const copy = COPY[mode];
  const switchMode = (next: AuthMode) => {
    setMessage(null);
    onModeChange(next);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage({ text: mode === 'create' ? 'Creating your account…' : 'Signing in…', error: false });
    try {
      if (mode === 'create') {
        const session = await signUp(email.trim(), password, handle.trim());
        if (!session) {
          setMessage({
            text: 'Check your email to confirm the account, then return here to sign in.',
            error: false,
          });
          return;
        }
        toast.show('Welcome to SMUSCoin.');
      } else {
        await signIn(email.trim(), password);
        toast.show('Signed in.');
      }
      setPassword('');
      onDone();
    } catch (error) {
      setMessage({
        text: isEmailRateLimit(error)
          ? 'Supabase’s built-in email sender allows only 2 emails per hour across this project. Configure custom SMTP in Supabase, or temporarily turn off Confirm email while testing.'
          : errorMessage(error, 'Authentication failed.'),
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2.5 text-[15px] font-bold tracking-tight">
        <BrandImage className="size-9 rounded-[9px]" />
        <span>
          SMUS<span className="text-lime">COIN</span>
        </span>
      </div>
      <h2 id="auth-title" className="text-2xl leading-tight font-bold tracking-[-0.045em]">
        {copy.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>

      <Segmented
        className="my-4"
        label="Account"
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'create', label: 'Create account' },
          { value: 'login', label: 'Sign in' },
        ]}
      />

      <form className="grid gap-3" onSubmit={submit}>
        {mode === 'create' && (
          <Field label="Trader name" hint="3 to 20 letters, numbers or underscores. Others can see it.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                required
                minLength={3}
                maxLength={20}
                pattern={HANDLE_PATTERN.source.slice(1, -1)}
                autoComplete="username"
                placeholder="cafeteria_whale"
                autoFocus
              />
            )}
          </Field>
        )}
        <Field label="Email">
          {({ id }) => (
            <Input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              autoFocus={mode === 'login'}
            />
          )}
        </Field>
        <Field label="Password">
          {({ id }) => (
            <Input
              id={id}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              placeholder="At least 8 characters"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" block loading={busy}>
          {copy.submit}
        </Button>
        {message && (
          <p
            role={message.error ? 'alert' : 'status'}
            className={cn('text-center text-[13px] leading-normal', message.error ? 'text-bad' : 'text-good')}
          >
            {message.text}
          </p>
        )}
      </form>

      <Button className="mt-3" block onClick={onDone}>
        Look around without an account
      </Button>
      <p className="mt-4 text-xs leading-relaxed text-faint">
        Your email is only used to sign in. Your trader name, balance and trades are public. Use a password
        you don’t use anywhere else.
      </p>
    </div>
  );
}
