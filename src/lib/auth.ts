import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import { env } from "@/lib/env";
import * as authSchema from "@/db/auth-schema";
import { sendEmail } from "@/lib/email";
import { after } from "next/server";

export const auth = betterAuth({
  appName: "SceneProof",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: 60 * 60, // 1 hour

    async sendResetPassword({ user, url }) {
      after(async () => {
        try {
          await sendEmail({
            to: user.email,
            subject: "Reset your SceneProof password",
            text: [
              "We received a request to reset your SceneProof password.",
              "",
              "Open this link to choose a new password:",
              url,
              "",
              "This link expires in one hour.",
              "If you did not request a password reset, you can safely ignore this email.",
            ].join("\n"),
          });
        } catch (error) {
          console.error("Failed to send password reset email:", error);
        }
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60, // 1 hour

    async sendVerificationEmail({ user, url }) {
      after(async () => {
        try {
          await sendEmail({
            to: user.email,
            subject: "Verify your email address",
            text: [
              "Verify your email address to continue with SceneProof.",
              "",
              url,
              "",
              "This link expires in one hour.",
              "If you did not request this email, you can ignore it.",
            ].join("\n"),
          });
        } catch (error) {
          console.error("Failed to send verification email:", error);
        }
      });
    },
  },
});
