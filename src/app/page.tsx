import { TriviaGameClient } from "@/components/trivia-game-client";
import { getServerSession, isNeonAuthConfigured } from "@/lib/auth/server";

export default async function Home() {
  const session = await getServerSession();
  const initialUser = session
    ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      }
    : null;

  return (
    <TriviaGameClient
      initialUser={initialUser}
      authConfigured={isNeonAuthConfigured()}
    />
  );
}
