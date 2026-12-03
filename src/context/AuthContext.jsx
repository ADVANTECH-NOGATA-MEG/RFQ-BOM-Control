import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { UserService } from '../services/UserService';
import { RoleService } from '../services/RoleService';

const AuthContext = createContext();

const SESSION_KEY = 'rfq_session';

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const saved = localStorage.getItem(SESSION_KEY);
            return saved ? JSON.parse(saved) : null;
        } catch (e) {
            console.error("[AuthContext] Failed to parse session", e);
            localStorage.removeItem(SESSION_KEY);
            return null;
        }
    });


    const hydratingRef = useRef(false);

    // Handle session hydration for new permissions
    useEffect(() => {
        if (user && !user.permissions_hydrated && !hydratingRef.current) {
            console.log("[AuthContext] Hydrating permissions for role:", user.role);
            hydratingRef.current = true;
            const refreshPermissions = async () => {
                try {
                    console.log("[AuthContext] Fetching permissions from RoleService...");
                    const permissions = await RoleService.getRolePermissions(user.role);
                    const updatedUser = { ...user, permissions, permissions_hydrated: true };
                    console.log("[AuthContext] Permissions hydrated successfully:", Object.keys(permissions || {}).length, "keys found");
                    setUser(updatedUser);
                    localStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
                } catch (e) {
                    console.error("[AuthContext] Failed to hydrate permissions", e);
                } finally {
                    hydratingRef.current = false;
                }
            };
            refreshPermissions();
        } else if (user && user.permissions_hydrated) {
            console.log("[AuthContext] Session already hydrated");
        }
    }, [user]);


    const login = async (username, password) => {
        const found = await UserService.authenticate(username, password);
        if (found) {
            // Get role permissions for UI control
            const permissions = await RoleService.getRolePermissions(found.role);
            const session = {
                id: found.id,
                name: found.name,
                username: found.username,
                email: found.email,
                role: found.role,
                permissions: permissions,
                permissions_hydrated: true
            };
            setUser(session);
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
            return true;
        }
        return false;
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem(SESSION_KEY);
    };

    return (
        <AuthContext.Provider value={{ user, login, logout, setUser }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
