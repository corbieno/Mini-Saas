import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { localFixturesEnabled } from "@/lib/local-fixtures";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next?.startsWith("/") ? params.next : "/dashboard";

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-16">
      <div className="flex w-full max-w-md flex-col gap-4">
        <LoginForm nextPath={nextPath} initialError={params.error} />
        {localFixturesEnabled() ? (
          <p className="text-center text-sm text-muted-foreground">
            <Link href={`/api/local-fixture?next=${encodeURIComponent(nextPath)}`} className="underline">
              Open the local preview session
            </Link>
          </p>
        ) : null}
      </div>
    </main>
  );
}
