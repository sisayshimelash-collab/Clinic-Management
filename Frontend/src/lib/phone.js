// Shows a 10-digit local number as "0943 202 300". Anything else is shown as it was entered.
export function formatPhone(phone) {
  const text = String(phone ?? '');
  return /^\d{10}$/.test(text) ? `${text.slice(0, 4)} ${text.slice(4, 7)} ${text.slice(7)}` : text;
}
