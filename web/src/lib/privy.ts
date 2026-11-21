export function getPrivyAppId() {
  return (process.env.NEXT_PUBLIC_PRIVY_APP_ID || "").trim();
}

export function isPrivyConfigured() {
  return Boolean(getPrivyAppId());
}
