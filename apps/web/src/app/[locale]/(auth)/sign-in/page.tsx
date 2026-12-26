import { AuthForm } from "@/components/app/auth-forms";
import { safeNext } from "@/lib/safe-next";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthForm mode="sign-in" next={safeNext(next)} />;
}
