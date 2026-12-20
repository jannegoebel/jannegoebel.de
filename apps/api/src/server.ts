import { pino } from "pino";
import { loadEnvironment } from "./config/environment.ts";
import { loggerOptions } from "./logging/logger.ts";

// The application factory and graceful shutdown arrive in slice A6.
const environment = loadEnvironment(process.env);
const logger = pino(loggerOptions(environment));
logger.info({ environment: environment.NODE_ENV }, "environment_valid");
