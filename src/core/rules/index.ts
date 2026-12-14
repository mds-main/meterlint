import type { Rule } from '../types.js';
import { aiCallInLoop } from './ai/call-in-loop.js';
import { aiExcessiveRetries } from './ai/excessive-retries.js';
import { aiMissingMaxTokens } from './ai/missing-max-tokens.js';
import { aiMissingTimeout } from './ai/missing-timeout.js';
import { aiPythonCallInLoop } from './ai/python-call-in-loop.js';
import { aiPythonMissingMaxTokens } from './ai/python-missing-max-tokens.js';
import { aiUnboundedAgentSteps } from './ai/unbounded-agent-steps.js';
import { aiUnguardedPublicEndpoint } from './ai/unguarded-public-endpoint.js';
import { apiNoStoreFetchInRsc } from './api/no-store-fetch-in-rsc.js';
import { apiUnthrottledClientPolling } from './api/unthrottled-client-polling.js';
import { apiUnverifiedWebhookHandler } from './api/unverified-webhook-handler.js';
import { dbQueryInLoop } from './db/query-in-loop.js';
import { dbSelectStar } from './db/select-star.js';
import { dbUnboundedQuery } from './db/unbounded-query.js';
import { dbUnpooledServerlessConnection } from './db/unpooled-serverless-connection.js';
import { serverlessForceDynamicPublicPage } from './serverless/force-dynamic-public-page.js';
import { serverlessHighFrequencyCron } from './serverless/high-frequency-cron.js';
import { serverlessLargePublicAsset } from './serverless/large-public-asset.js';
import { serverlessMiddlewareMissingMatcher } from './serverless/middleware-missing-matcher.js';
import { serverlessMissingMaxDuration } from './serverless/missing-max-duration.js';
import { serverlessUnboundedStaticParams } from './serverless/unbounded-static-params.js';
import { serverlessWildcardImageRemotePatterns } from './serverless/wildcard-image-remote-patterns.js';

export const ALL_RULES: readonly Rule[] = [
  // AI / LLM (8)
  aiMissingMaxTokens,
  aiUnboundedAgentSteps,
  aiCallInLoop,
  aiMissingTimeout,
  aiUnguardedPublicEndpoint,
  aiExcessiveRetries,
  aiPythonMissingMaxTokens,
  aiPythonCallInLoop,
  // Serverless / Edge / CDN (7)
  serverlessWildcardImageRemotePatterns,
  serverlessMiddlewareMissingMatcher,
  serverlessMissingMaxDuration,
  serverlessForceDynamicPublicPage,
  serverlessLargePublicAsset,
  serverlessHighFrequencyCron,
  serverlessUnboundedStaticParams,
  // Database (4)
  dbSelectStar,
  dbUnboundedQuery,
  dbQueryInLoop,
  dbUnpooledServerlessConnection,
  // Metered APIs & Client Polling (3)
  apiUnthrottledClientPolling,
  apiUnverifiedWebhookHandler,
  apiNoStoreFetchInRsc,
];

export const RULES_BY_ID: ReadonlyMap<string, Rule> = new Map(
  ALL_RULES.map((rule) => [rule.id, rule]),
);
