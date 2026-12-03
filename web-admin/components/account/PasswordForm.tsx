'use client';

import { useActionState } from 'react';
import { changePassword, type PasswordState } from '@/app/admin/account/actions';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import { SubmitButton } from '../ui/SubmitButton';

export function PasswordForm() {
  const [state, action] = useActionState<PasswordState, FormData>(changePassword, {});
  return (
    <form
      action={action}
      className="highlight max-w-lg rounded-panel border border-hairline bg-raised"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 className="text-[15px] font-semibold text-ink">Нууц үг</h2>
        {state.error && <Notice>{state.error}</Notice>}
        {state.done && (
          <Notice tone="success">Нууц үг солигдлоо. Бусад төхөөрөмжөөс гарсан.</Notice>
        )}
        <Field
          id="current"
          label="Одоогийн нууц үг"
          type="password"
          autoComplete="current-password"
          required
        />
        <Field
          id="next"
          label="Шинэ нууц үг"
          type="password"
          autoComplete="new-password"
          minLength={8}
          hint="Дор хаяж 8 тэмдэгт."
          required
        />
        <Field
          id="repeat"
          label="Шинэ нууц үг давтах"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <div className="flex justify-end border-t border-hairline px-5 py-3">
        <SubmitButton pending="Хадгалж байна…" className="h-10 w-auto px-4 text-sm">
          Нууц үг солих
        </SubmitButton>
      </div>
    </form>
  );
}
