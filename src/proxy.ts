import { NextRequest, NextResponse } from "next/server";
import { decryptSessionCookie } from "@/lib/session";

// Chequeo optimista (solo la firma de la cookie, sin BD): manda a /login a
// quien no tiene sesión antes de renderizar nada. La verificación real
// contra la BD vive en dal.ts (verifySession), que usan todas las páginas y
// Server Actions.
const publicRoutes = ["/login", "/register"];

export default async function proxy(req: NextRequest) {
  // Las Server Actions llegan como POST a la misma ruta; cada una verifica su sesión por dentro.
  if (req.method !== "GET") return NextResponse.next();

  const path = req.nextUrl.pathname;
  const isPublic = publicRoutes.includes(path);
  const payload = await decryptSessionCookie(req.cookies.get("session")?.value);
  const isAuthenticated = Boolean(payload?.userId && payload?.sessionId);

  if (!isPublic && !isAuthenticated) return NextResponse.redirect(new URL("/login", req.nextUrl));
  if (isPublic && isAuthenticated) return NextResponse.redirect(new URL("/run", req.nextUrl));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$).*)"],
};
