const roleLabels = {
  admin: 'Admin',
  moderator: 'Mod',
}

export default function RoleBadges({ roles }) {
  if (!Array.isArray(roles) || roles.length === 0) return null

  return (
    <span className="role-badges">
      {roles.map(({ role }) => roleLabels[role] && (
        <span className={`role-badge role-badge-${role}`} key={role}>
          {roleLabels[role]}
        </span>
      ))}
    </span>
  )
}
