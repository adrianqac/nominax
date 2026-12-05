import { connection } from "next/server";
import { AuthForm } from "@/components/features/auth-form";
import { isRegistrationOpen } from "@/lib/registration";

export default async function LoginPage() {
  await connection();
  return <AuthForm mode="login" allowRegister={isRegistrationOpen()} />;
}
