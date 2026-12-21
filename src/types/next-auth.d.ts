import type { Role, AccountStatus } from "@/lib/db-types";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: Role;
      firmId: string | null;
      firmCode: string | null;
      firmName: string | null;
      status: AccountStatus;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    name: string;
    email: string;
    role: Role;
    firmId: string | null;
    firmCode: string | null;
    firmName: string | null;
    status: AccountStatus;
  }
}
