import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { Role, AccountStatus, ApplicationStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel, FirmModel, CAApplicationModel } from "@/models";
import { logActivity } from "@/lib/activity-logger";

class AuthErrorWithCode extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 hours
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        loginType: { label: "Login Type", type: "text" },
      },
      async authorize(credentials) {
        const rawEmail = typeof credentials?.email === "string" ? credentials.email : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        const loginType =
          typeof credentials?.loginType === "string" ? credentials.loginType : "standard";

        const email = rawEmail.toLowerCase().trim();
        if (!email || !password) {
          throw new AuthErrorWithCode("INVALID_CREDENTIALS");
        }

        let user;
        let firm = null;
        try {
          await connectDB();
          user = await UserModel.findOne({ email }).lean();
          if (user?.firmId) {
            firm = await FirmModel.findById(user.firmId).lean();
          }
        } catch (err) {
          console.error("[Auth] Database error during login:", err);
          throw new AuthErrorWithCode("DATABASE_ERROR");
        }

        if (!user) {
          if (loginType !== "super-admin") {
            const application = await CAApplicationModel.findOne({ email })
              .select("status")
              .lean();
            if (application?.status === ApplicationStatus.PENDING) {
              throw new AuthErrorWithCode("PENDING_APPROVAL");
            }
            if (application?.status === ApplicationStatus.REJECTED) {
              throw new AuthErrorWithCode("APPLICATION_REJECTED");
            }
          }
          throw new AuthErrorWithCode("INVALID_CREDENTIALS");
        }

        if (loginType === "super-admin" && user.role !== Role.SUPER_ADMIN) {
          throw new AuthErrorWithCode("SUPER_ADMIN_ONLY");
        }
        if (loginType !== "super-admin" && user.role === Role.SUPER_ADMIN) {
          throw new AuthErrorWithCode("USE_SUPER_ADMIN_PORTAL");
        }

        const passwordValid = await bcrypt.compare(password, user.passwordHash);
        if (!passwordValid) {
          await logActivity({
            userId: user._id.toString(),
            firmId: user.firmId ? user.firmId.toString() : null,
            action: "LOGIN_FAILED",
            entityType: "User",
            entityId: user._id.toString(),
            details: { reason: "Invalid password" },
          });
          throw new AuthErrorWithCode("INVALID_CREDENTIALS");
        }

        if (user.status === AccountStatus.SUSPENDED) {
          await logActivity({
            userId: user._id.toString(),
            firmId: user.firmId ? user.firmId.toString() : null,
            action: "LOGIN_BLOCKED",
            entityType: "User",
            entityId: user._id.toString(),
            details: { reason: "User account suspended" },
          });
          throw new AuthErrorWithCode("ACCOUNT_SUSPENDED");
        }

        if (user.status === AccountStatus.INACTIVE) {
          await logActivity({
            userId: user._id.toString(),
            firmId: user.firmId ? user.firmId.toString() : null,
            action: "LOGIN_BLOCKED",
            entityType: "User",
            entityId: user._id.toString(),
            details: { reason: "User account deactivated" },
          });
          throw new AuthErrorWithCode("ACCOUNT_INACTIVE");
        }

        if (user.role !== Role.SUPER_ADMIN) {
          if (!firm) {
            throw new AuthErrorWithCode("FIRM_NOT_FOUND");
          }
          if (firm.status === AccountStatus.SUSPENDED) {
            await logActivity({
              userId: user._id.toString(),
              firmId: firm._id.toString(),
              action: "LOGIN_BLOCKED",
              entityType: "Firm",
              entityId: firm._id.toString(),
              details: { reason: "Firm suspended" },
            });
            throw new AuthErrorWithCode("FIRM_SUSPENDED");
          }
          if (firm.status === AccountStatus.INACTIVE) {
            await logActivity({
              userId: user._id.toString(),
              firmId: firm._id.toString(),
              action: "LOGIN_BLOCKED",
              entityType: "Firm",
              entityId: firm._id.toString(),
              details: { reason: "Firm deactivated" },
            });
            throw new AuthErrorWithCode("FIRM_INACTIVE");
          }
        }

        await logActivity({
          userId: user._id.toString(),
          firmId: user.firmId ? user.firmId.toString() : null,
          action: "LOGIN_SUCCESS",
          entityType: "User",
          entityId: user._id.toString(),
          details: { role: user.role },
        });

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          firmId: user.firmId ? user.firmId.toString() : null,
          firmCode: firm?.firmId ?? null,
          firmName: firm?.name ?? null,
          status: user.status,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.firmId = user.firmId;
        token.firmCode = user.firmCode;
        token.firmName = user.firmName;
        token.status = user.status;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.firmId = (token.firmId as string | null) ?? null;
        session.user.firmCode = (token.firmCode as string | null) ?? null;
        session.user.firmName = (token.firmName as string | null) ?? null;
        session.user.status = token.status as AccountStatus;
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.id) {
        await logActivity({
          userId: message.token.id as string,
          firmId: (message.token.firmId as string | null) ?? null,
          action: "LOGOUT",
          entityType: "User",
          entityId: message.token.id as string,
        });
      }
    },
  },
});
