import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthForm } from "@/components/features/auth-form";
import { isRegistrationOpen } from "@/lib/registration";

export default async function RegisterPage() {
  await connection();
  if (!isRegistrationOpen()) redirect("/login");
  return <AuthForm mode="register" />;
}
