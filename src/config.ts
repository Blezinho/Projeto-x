export const ADMIN_WHATSAPP = "258845787603";
export const ADMIN_EMAIL = (
  import.meta.env.VITE_ADMIN_EMAIL || "pagefy01@gmail.com"
)
  .trim()
  .toLowerCase();
export const CURRENCY = "MZN" as const;
export const GUARANTEE_DAYS = 7;
export const ACTIVATION_LINK_HOURS = 48;

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL);
}
