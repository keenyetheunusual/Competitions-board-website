import serverless from "serverless-http";
import app from "../../server.ts";

// Reuse the existing Express API as a Netlify Function.
// Netlify rewrites /api/* requests to this function while preserving the /api path.
export const handler = serverless(app);
