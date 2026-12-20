import { loadEnvironment } from "./config/environment.ts";

// The application factory and graceful shutdown arrive in slice A6.
const environment = loadEnvironment(process.env);
console.info(`api: ${environment.NODE_ENV} environment is valid, nothing to start yet`);
