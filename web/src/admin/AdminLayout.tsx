import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="admin">
      <aside className="sidebar">
        <Link to="/admin" className="sidebar-brand">
          InPresent <span>Admin</span>
        </Link>

        <nav className="sidebar-nav" aria-label="Admin">
          <NavLink to="/admin" end>
            <Icon name="chat" /> Questions
          </NavLink>
          {user.role === "admin" && (
            <>
              <NavLink to="/admin/images">
                <Icon name="image" /> Images
              </NavLink>
              <NavLink to="/admin/accounts">
                <Icon name="users" /> Accounts
              </NavLink>
              <NavLink to="/admin/settings">
                <Icon name="settings" /> Settings
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-foot">
          <a href="/" target="_blank" rel="noreferrer" className="sidebar-link">
            <Icon name="external" size={18} /> View site
          </a>
          <div className="me">
            <span className="avatar" aria-hidden="true">{initials(user.displayName)}</span>
            <div>
              <strong>{user.displayName}</strong>
              <span className="me-role">{user.role === "admin" ? "Admin" : "Member"}</span>
            </div>
          </div>
          <button className="btn btn-dark" onClick={logout}>Log out</button>
        </div>
      </aside>

      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}