"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, registerAction, type AuthFormState } from "@/app/actions/auth";
import { errorText } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";

export function AuthForm({ mode, allowRegister = true }: { mode: "login" | "register"; allowRegister?: boolean }) {
  const t = useT();
  const a = t.auth;
  const isLogin = mode === "login";
  const [state, action, pending] = useActionState<AuthFormState, FormData>(isLogin ? loginAction : registerAction, {});
  const err = (k: string) => {
    const key = state.errors?.[k]?.[0];
    return key ? <p className="hint err">{errorText(t, key)}</p> : null;
  };

  return (
    <form action={action}>
      <h2>{isLogin ? a.signIn : a.createAccount}</h2>
      <div className="field">
        <label htmlFor="username">{a.username}</label>
        <input type="text" id="username" name="username" autoComplete="username" required />
        {err("username")}
      </div>
      <div className="field">
        <label htmlFor="password">{a.password}</label>
        <input type="password" id="password" name="password" autoComplete={isLogin ? "current-password" : "new-password"} required />
        {err("password")}
      </div>
      {!isLogin && (
        <div className="field">
          <label htmlFor="confirmPassword">{a.confirmPassword}</label>
          <input type="password" id="confirmPassword" name="confirmPassword" autoComplete="new-password" required />
          {err("confirmPassword")}
        </div>
      )}
      {state.formError && <p className="hint err" role="alert">{errorText(t, state.formError)}</p>}
      <div className="actions">
        <button className="btn block" type="submit" disabled={pending}>
          {isLogin ? a.signIn : a.createAccount}
        </button>
      </div>
      {(!isLogin || allowRegister) && (
      <p className="hint mt-4">
        {isLogin ? (
          <>{a.noAccount} <Link href="/register" className="ok">{a.createOne}</Link></>
        ) : (
          <>{a.haveAccount} <Link href="/login" className="ok">{a.signIn}</Link></>
        )}
      </p>
      )}
    </form>
  );
}
