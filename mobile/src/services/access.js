export function requireAccount(user, action, prompt) {
  if (user) return true;
  prompt(action);
  return false;
}
