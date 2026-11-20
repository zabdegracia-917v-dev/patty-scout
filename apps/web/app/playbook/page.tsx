import { HomeChat } from '../HomeChat';

export default function PlaybookPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-4 p-4 md:p-6">
      <HomeChat view="playbook" />
    </main>
  );
}
