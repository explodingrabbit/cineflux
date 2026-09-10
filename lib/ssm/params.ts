import { GetParameterCommand } from "@aws-sdk/client-ssm";
import { ssm } from "./client";

const cache = new Map<string, string>();

// Cached for the process lifetime — a warm compute instance shouldn't hit SSM on every request.
export async function getParameter(name: string): Promise<string> {
	const cached = cache.get(name);
	if (cached) return cached;

	const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
	const value = res.Parameter?.Value;
	if (!value) throw new Error(`SSM parameter ${name} is not configured`);

	cache.set(name, value);
	return value;
}
