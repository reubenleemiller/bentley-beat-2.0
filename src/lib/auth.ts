import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { collection } from "./db";

const COOKIE = "staffroom_session";
const secret = () => {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32)
    throw new Error(
      "SESSION_SECRET must be configured with at least 32 characters.",
    );
  return new TextEncoder().encode(value);
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  staffRole?: string;
  notificationDelivery?: "email" | "push";
  role: "teacher" | "admin";
  status: "active" | "inactive" | "pending_verification";
};

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function setSession(user: SessionUser) {
  const token = await new SignJWT({
    userId: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  cookies().set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSession() {
  cookies().delete(COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.userId || typeof payload.userId !== "string") return null;
    const users = await collection<
      SessionUser & { _id?: unknown; passwordHash?: string }
    >("users");
    const user = await users.findOne(
      { id: payload.userId },
      { projection: { passwordHash: 0 } },
    );
    if (!user || user.status !== "active") return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}
