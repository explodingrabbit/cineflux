import "server-only";
import { CognitoJwtVerifier } from "aws-jwt-verify";

// Must stay in sync with the app client config in lib/cognito/client.tsx.
const verifier = CognitoJwtVerifier.create({
	userPoolId: "ap-southeast-2_91F42CEZo",
	tokenUse: "access",
	clientId: "26i590dur4cjmq2ak3dbbtapf",
});

// For use in secured API routes: verifies the request's Bearer token and
// returns the signed-in user's `sub`, or null if the token is missing,
// malformed, or fails verification. Callers decide how to respond (e.g.
// a 401) since not every route that can identify a user requires one.
export async function getUserSub(request: Request): Promise<string | null> {
	const authHeader = request.headers.get("authorization");
	if (!authHeader?.startsWith("Bearer ")) return null;

	const token = authHeader.slice("Bearer ".length);
	try {
		const payload = await verifier.verify(token);
		return payload.sub;
	} catch {
		return null;
	}
}
