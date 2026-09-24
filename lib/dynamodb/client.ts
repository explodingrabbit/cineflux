import "server-only";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({ region: process.env.AWS_REGION ?? "ap-southeast-2" });
export const ddb = DynamoDBDocumentClient.from(client);

const APP = "cineflux";
export const tableName = (base: string) => `${APP}-${base}`;

// Minimal shape — lets tests inject a fake ({ send: vi.fn() }) without
// constructing (or mocking the construction of) a real DynamoDB client.
export type DdbClient = Pick<DynamoDBDocumentClient, 'send'>;
