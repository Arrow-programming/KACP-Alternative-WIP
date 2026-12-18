const roleLabels = {
  admin: 'Admin',
  moderator: 'Mod',
};

export default function RoleBadges({ roles }) {
  if (!Array.isArray(roles) || roles.length === 0) return null;

  const role = roles.some(({ role }) => role === 'admin')
    ? 'admin'
    : roles.some(({ role }) => role === 'moderator') ? 'moderator' : null;

  if (!role) return null;

  return (
    <span className="role-badges">
      <span className={`role-badge role-badge-${role}`}>
        {roleLabels[role]}
      </span>
    </span>
  );
}
