"use client";

import { ComponentProps, useMemo } from "react";
import { AuthProvider as OidcAuthProvider, useAuth as useOidcAuth } from "react-oidc-context";

const cognitoAuthConfig = {
    authority: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_91F42CEZo",
    client_id: "26i590dur4cjmq2ak3dbbtapf",
    //redirect_uri: "https://d84l1y8p4kdic.cloudfront.net",
    redirect_uri: "http://localhost:3000/auth/callback",
    response_type: "code",
    scope: "email openid phone",
    onSigninCallback: () => {
        window.history.replaceState({}, document.title, window.location.pathname);
    },
} satisfies ComponentProps<typeof OidcAuthProvider>;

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
    const auth = useOidcAuth();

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