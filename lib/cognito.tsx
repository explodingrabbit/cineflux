import { useMemo } from "react";
import { AuthProvider as OidcAuthProvider, useAuth as UseOidcAuth } from "react-oidc-context";

const cognitoAuthConfig = {
    authority: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_91F42CEZo",
    client_id: "26i590dur4cjmq2ak3dbbtapf",
    redirect_uri: "https://d84l1y8p4kdic.cloudfront.net",
    response_type: "code",
    scope: "email openid phone",
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    return (
        <OidcAuthProvider {...cognitoAuthConfig}>
            {children}
        </OidcAuthProvider>
    );
};

const signOutRedirect = () => {
    const clientId = "26i590dur4cjmq2ak3dbbtapf";
    const logoutUri = "<logout uri>";
    const cognitoDomain = "https://ap-southeast-291f42cezo.auth.ap-southeast-2.amazoncognito.com";
    window.location.href = `${cognitoDomain}/logout?client_id=${clientId}&logout_uri=${encodeURIComponent(logoutUri)}`;
};

export const useAuth = () => {
    const auth = UseOidcAuth();

    const result = useMemo(() => {
        return {
            ...auth,
            signOut: () => {
                auth.signoutRedirect();
                signOutRedirect();
            },
        };
    }, [auth]);

    return result;
};