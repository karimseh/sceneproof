import "server-only";
import nodemailer from "nodemailer";
import { env } from "@/lib/env";

const transporter = nodemailer.createTransport(env.SMTP_URL);

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
};

export async function sendEmail({
  to,
  subject,
  text,
}: EmailMessage): Promise<void> {
  await transporter.sendMail({
    from: {
      name: "Sceneproof",
      address: env.EMAIL_FROM,
    },
    to,
    subject,
    text,
  });
}
