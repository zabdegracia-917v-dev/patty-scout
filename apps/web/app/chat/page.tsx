import { HomeChat } from '../HomeChat';

export default function ChatPage() {
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col gap-4 p-4 md:p-6">
      <HomeChat view="chat" />
    </main>
  );
}
