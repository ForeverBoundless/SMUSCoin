import { LogIn } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { useAuth } from './auth-context';

/** Shown in place of a page that needs an account. */
export function SignInPrompt({ title, children }: { title: string; children: string }) {
  const { ready, openAuth } = useAuth();
  if (!ready) {
    return (
      <Card>
        <Skeleton className="mx-auto h-24 w-full max-w-md" />
      </Card>
    );
  }
  return (
    <Card>
      <EmptyState
        icon={<LogIn aria-hidden className="size-7" />}
        title={title}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => openAuth('login')}>
              Sign in
            </Button>
            <Button onClick={() => openAuth('create')}>Create a free account</Button>
          </div>
        }
      >
        {children}
      </EmptyState>
    </Card>
  );
}
