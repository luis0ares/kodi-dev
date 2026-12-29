import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { col, group, record, sub, tableOf, type Layout } from '../layout.js';
import { PRD_COMMON_LAYOUT, PRD_HEAD_HEADINGS, PRD_TAIL_HEADINGS, prdBase } from './base.js';

export const prdIntegration = (mode: Mode) => {
  const { Text, rows, list, section, document } = prdBase(mode, 'integration');
  return document({
    externalSystem: section(
      z.object({ system: Text, owner: Text, documentation: Text, environments: Text }),
    ),
    integrationFlows: section(
      rows(
        z.object({
          flow: Text,
          trigger: Text,
          direction: Text,
          dataExchanged: Text,
          frequency: Text,
        }),
      ),
    ),
    authenticationAndSecurity: section(
      z.object({
        authenticationMethod: Text,
        credentialManagement: Text,
        sensitiveDataExchanged: Text,
      }),
    ),
    errorHandlingAndLimits: section(
      z.object({
        failureScenarios: rows(z.object({ scenario: Text, expectedBehavior: Text })),
        limits: list(z.object({ limit: Text, value: Text })),
      }),
    ),
  });
};

export const PrdIntegrationDraft = prdIntegration('draft');
export const PrdIntegrationComplete = prdIntegration('complete');
export type PrdIntegration = z.infer<typeof PrdIntegrationComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_INTEGRATION_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  externalSystem: 'External System',
  integrationFlows: 'Integration Flows',
  authenticationAndSecurity: 'Authentication and Security',
  errorHandlingAndLimits: 'Error Handling and Limits',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_INTEGRATION_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  externalSystem: record(
    ['Item', 'Value'],
    ['System', 'system'],
    ['Owner / Vendor', 'owner'],
    ['Documentation', 'documentation'],
    ['Environments (sandbox, production)', 'environments'],
  ),
  integrationFlows: tableOf(
    col('Flow', 'flow'),
    col('Trigger', 'trigger'),
    col('Direction', 'direction'),
    col('Data exchanged', 'dataExchanged'),
    col('Frequency', 'frequency'),
  ),
  authenticationAndSecurity: record(
    ['Aspect', 'Details'],
    ['Authentication method', 'authenticationMethod'],
    ['Credential management', 'credentialManagement'],
    ['Sensitive data exchanged', 'sensitiveDataExchanged'],
  ),
  errorHandlingAndLimits: group(
    sub(
      'Failure Scenarios',
      'failureScenarios',
      tableOf(col('Scenario', 'scenario'), col('Expected behavior', 'expectedBehavior')),
    ),
    sub('Limits', 'limits', tableOf(col('Limit', 'limit'), col('Value', 'value'))),
  ),
};
