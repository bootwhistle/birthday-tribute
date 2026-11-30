/** Runtime configuration, read from environment variables on the server. */

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export type SiteConfig = {
  honoreeName: string;
  eventTitle: string;
  eventDateLabel: string | null;
  submitBy: string | null;
  submissionsOpen: boolean;
  maxUploadMb: number;
  maxRecordSeconds: number;
};

export function siteConfig(): SiteConfig {
  const honoreeName = process.env.HONOREE_NAME || "Dad";
  const date = process.env.EVENT_DATE;
  return {
    honoreeName,
    eventTitle: process.env.EVENT_TITLE || `${honoreeName}'s 80th Birthday`,
    // Noon local time so the date never shifts across time zones.
    eventDateLabel: date
      ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      : null,
    submitBy: process.env.SUBMIT_BY || null,
    submissionsOpen: process.env.SUBMISSIONS_OPEN !== "false",
    maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 500),
    maxRecordSeconds: Number(process.env.MAX_RECORD_SECONDS || 180),
  };
}
