"use client";

import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { Field, Input, describedBy } from "@/components/ui/form";
import { FormMessage, SubmitButton } from "@/components/ui/client";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<LoginState, FormData>(loginAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field id="email" label="E-mail" error={fe?.email} required>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state?.email ?? ""}
          {...describedBy("email", fe?.email)}
        />
      </Field>
      <Field id="password" label="Password" error={fe?.password} required>
        <Input id="password" name="password" type="password" autoComplete="current-password" required {...describedBy("password", fe?.password)} />
      </Field>
      <SubmitButton className="w-full" pendingLabel="Signing in…">
        <LogIn className="size-4" aria-hidden /> Sign in
      </SubmitButton>
    </form>
  );
}
