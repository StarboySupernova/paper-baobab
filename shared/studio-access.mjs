// Editor visibility is separate from Content Lake API permissions.
export function isAdministrator(user) {
  return Boolean(Array.isArray(user?.roles) &&
    user.roles.some((role) => role?.name === "administrator"));
}
